import { ministryPrices } from "../scripts/moa.mjs";
import { eventImpact, classifyArticles } from "../lib/article-impact.js";
import { createClient } from "@supabase/supabase-js";
import {
  combineLinks,
  dateInZone,
  normalize,
  migrate,
} from "../lib/edition.js";
import {
  markets,
  mergePrices,
  officialPrices,
  pressPrices,
} from "../scripts/markets.mjs";
import { evidenceFingerprint } from "../scripts/events.mjs";
import { collectSources, gapSearch } from "../scripts/sources.mjs";
import { loadWeather } from "../scripts/weather.mjs";
import { processArticles, shouldReplace } from "../scripts/events.mjs";
import districts from "../scripts/district-index.json" with { type: "json" };
import landmarks from "../scripts/landmarks.json" with { type: "json" };
function database() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
export async function prepareEdition(day, stage, capture) {
  "use step";
  const now = new Date(capture),
    start = Date.parse(day + "T00:00:00+06:00");
  if (
    !/^\d{4}-\d\d-\d\d$/.test(day) ||
    !Number.isFinite(start) ||
    new Date(start + 21600000).toISOString().slice(0, 10) !== day ||
    !["partial", "full"].includes(stage) ||
    start > now.getTime() ||
    (stage === "full" && start + 86400000 > now.getTime())
  )
    throw Error("Invalid archive date");
  const cutoff = new Date(
    Math.min(now.getTime(), start + 86400000 - 1),
  ).toISOString();
  const { data, error } = await database()
    .from("daily_logs")
    .select("snapshot,revision")
    .eq("day", day)
    .maybeSingle();
  if (error) throw Error("Archive read failed: " + error.code);
  return {
    skip: !shouldReplace(data?.snapshot, { stage, updated: capture, cutoff }),
    old: data?.snapshot ? migrate(data.snapshot) : null,
    revision: data?.revision ?? 0,
    cutoff,
    capture,
  };
}
export async function readFeeds(day, stage, capture, cutoff, previous) {
  "use step";
  const [news, conditions] = await Promise.all([
    collectSources(day, cutoff, previous),
    loadWeather(day, stage, cutoff),
  ]);
  return { news, conditions };
}
export async function readMarket(day, stage, capture, previous) {
  "use step";
  const ministry = await ministryPrices(day).catch(() => {
    console.warn("MOA price feed unavailable", day);
    return [];
  });
  const hour = (new Date(capture).getUTCHours() + 6) % 24;
  if (stage !== "full" && (hour < 11 || (previous && hour % 3 !== 0)))
    return ministry;
  // Limit concurrent requests to the department's public report form.
  const cities = Object.keys(markets),
    rows = [];
  for (let i = 0; i < cities.length; i += 2) {
    const responses = await Promise.allSettled(
      cities.slice(i, i + 2).map((id) => officialPrices(id, day)),
    );
    for (const r of responses)
      if (r.status === "fulfilled") rows.push(...r.value);
  }
  return mergePrices(rows, ministry);
}
export async function recentEvents(day) {
  "use step";
  const start = new Date(Date.parse(day) - 30 * 86400000)
    .toISOString()
    .slice(0, 10);
  const { data, error } = await database()
    .from("daily_logs")
    .select("day,items:snapshot->events")
    .gte("day", start)
    .lte("day", new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10))
    .neq("day", day)
    .order("day", { ascending: false });
  if (error) throw Error("Recent archive unavailable");
  return data
    .flatMap((r) => (r.items || []).map((e) => ({ ...e, day: r.day })))
    .slice(0, 120);
}
export async function verifyBatch(
  articles,
  day,
  events,
  capture,
  reviewed = [],
) {
  "use step";
  articles = articles.filter((a) => !reviewed.includes(evidenceFingerprint(a)));
  const result = await processArticles(
    articles,
    day,
    districts,
    landmarks,
    events,
    {
      crossDay: true,
      capture,
      latestDay: dateInZone(capture, "Pacific/Kiritimati"),
    },
  );
  return {
    ...result,
    reviewed: result.success ? articles.map(evidenceFingerprint) : [],
  };
}
export async function linkRecords(
  articles,
  events,
  day,
  reviewed = [],
  reports = [],
) {
  "use step";
  const tiers = new Map(reports.map((r) => [r.url, r.tier]));
  const links = articles
    .filter((a) => dateInZone(a.publishedAt) === day)
    .map((a) => ({
      url: a.url,
      title: a.title,
      ...(tiers.has(a.url) ? { reportTier: tiers.get(a.url) } : {}),
      publisher: a.publisher,
      publishedAt: a.publishedAt,
      collectedAt: new Date().toISOString(),
      events: events
        .filter((e) => e.sources.some((s) => s.url === a.url))
        .map((e) => ({
          id: e.id,
          day: e.day ?? day,
          title: e.title,
          impact: eventImpact(e),
        })),
      ...(reviewed.includes(evidenceFingerprint(a))
        ? { reviewed: evidenceFingerprint(a) }
        : {}),
    }));
  return { links, prices: pressPrices(articles, day) };
}
export async function writeRelated(day, initial, events, capture) {
  "use step";
  const db = database();
  const changed = events.filter(
    (e) =>
      e.day !== day &&
      JSON.stringify(e) !==
        JSON.stringify(initial.find((x) => x.id === e.id && x.day === e.day)),
  );
  for (const target of new Set(changed.map((e) => e.day))) {
    const { data, error } = await db
      .from("daily_logs")
      .select("snapshot,revision")
      .eq("day", target)
      .maybeSingle();
    if (error) throw Error("Related archive unavailable");
    const current = data
      ? migrate(data.snapshot)
      : {
          day: target,
          version: 2,
          weather: [],
          stage: "partial",
          events: [],
          articleLinks: [],
          issues: [],
          cutoff: capture,
        };
    let next = [...current.events];
    for (const event of changed.filter((e) => e.day === target)) {
      const prior = initial.find((e) => e.id === event.id && e.day === target);
      const index = next.findIndex((e) => e.id === event.id);
      if (index < 0) next.push(event);
      else if (JSON.stringify(next[index]) !== JSON.stringify(event)) {
        if (
          !prior ||
          JSON.stringify({ ...next[index], day: target }) !==
            JSON.stringify(prior)
        )
          throw Error("Related event changed; retry from source");
        next[index] = event;
      }
    }
    const snapshot = normalize({ ...current, events: next, updated: capture });
    const table = db.from("daily_logs");
    const write = data
      ? table
          .update({ snapshot, revision: data.revision + 1 })
          .eq("day", target)
          .eq("revision", data.revision)
      : table.insert({ day: target, snapshot, revision: 1 });
    const saved = await write.select("day").single();
    if (saved.error) throw Error("Related archive changed");
  }
}
export async function discoverMore(day, capture, events, urls) {
  "use step";
  const covered = new Set(
    districts
      .filter((d) =>
        events.some((e) => e.district === d.id || e.districts?.includes(d.id)),
      )
      .map((d) => d.division),
  );
  const gaps = [...new Set(districts.map((d) => d.division))].filter(
    (d) => !covered.has(d),
  );
  if (!gaps.length) return { articles: [], issues: [] };
  if (!process.env.TAVILY_API_KEY)
    return { articles: [], issues: ["অতিরিক্ত ওয়েব অনুসন্ধান কনফিগার করা হয়নি।"] };
  const offset =
    (new Date(capture).getUTCHours() + Math.floor(Date.parse(day) / 86400000)) %
    gaps.length;
  const seen = new Set(urls),
    articles = [],
    issues = [];
  for (const division of [
    ...gaps.slice(offset),
    ...gaps.slice(0, offset),
  ].slice(0, 2)) {
    const extra = await gapSearch(day, division, capture);
    issues.push(...extra.issues);
    for (const article of extra.articles)
      if (!seen.has(article.url)) {
        articles.push(article);
        seen.add(article.url);
      }
  }
  return { articles, issues };
}
export async function publish(
  day,
  stage,
  context,
  reports,
  conditions,
  articles,
  events,
  issues,
  analysis = "complete",
  prices = [],
) {
  "use step";
  const db = database();
  const { old, cutoff } = context;
  const discovered = new Map(
    combineLinks(old?.articleLinks ?? [], articles).map((a) => [
      a.url,
      a.publisher,
    ]),
  );
  if (
    old &&
    !articles.length &&
    !conditions.weather.some(
      (w) => w.min !== null || w.max !== null || w.rain !== null,
    )
  )
    throw Error("All sources unavailable; retained published edition");
  const weather = conditions.weather.map((w) => {
    if (!old?.weather) return w;
    const previous = old.weather.find((p) => p.id === w.id);
    return previous
      ? {
          ...w,
          min: w.min ?? previous.min,
          max: w.max ?? previous.max,
          rain: w.rain ?? previous.rain,
        }
      : w;
  });
  const snapshot = normalize({
    ...old,
    version: 2,
    prices: mergePrices(old?.prices ?? [], prices),
    day,
    stage,
    cutoff,
    updated: context.capture,
    events: events.filter((e) => (e.day ?? day) === day),
    weather,
    issues: [...new Set(issues)],
    sourceReports: reports.map((report) => {
      const received = [...discovered.values()].filter(
        (name) => name === report.name,
      ).length;
      const status =
        received && report.status === "error"
          ? "partial"
          : received && report.status === "empty"
            ? "ok"
            : report.status;
      return { ...report, received, status };
    }),
    analysis,
    articleLinks: combineLinks(old?.articleLinks ?? [], articles),
    scoreVersion: 3,
  });

  const table = db.from("daily_logs");
  let revision = context.revision + 1;
  const write = context.revision
    ? table
        .update({ snapshot, revision })
        .eq("day", day)
        .eq("revision", context.revision)
    : table.insert({ day, snapshot, revision });
  let result = await write.select("day").maybeSingle();
  // A link-only update can occur during a batch. Merge only on an unchanged edition.
  for (
    let attempt = 0;
    attempt < 3 &&
    (result.error?.code === "23505" || (!result.error && !result.data));
    attempt++
  ) {
    const { data } = await db
      .from("daily_logs")
      .select("snapshot,revision")
      .eq("day", day)
      .maybeSingle();
    if (
      !data ||
      data.snapshot.linkRevision !== data.revision ||
      data.snapshot.linkBase > context.revision
    )
      break;
    snapshot.articleLinks = classifyArticles(
      combineLinks(data.snapshot.articleLinks, snapshot.articleLinks),
      snapshot.events,
      day,
    );
    snapshot.linksUpdated = data.snapshot.linksUpdated;
    revision = data.revision + 1;
    result = await db
      .from("daily_logs")
      .update({ snapshot, revision })
      .eq("day", day)
      .eq("revision", data.revision)
      .select("day")
      .maybeSingle();
  }
  if (result.error?.code === "23505" || (!result.error && !result.data)) {
    const { data } = await db
      .from("daily_logs")
      .select("snapshot")
      .eq("day", day)
      .maybeSingle();
    if (
      data &&
      !shouldReplace(data.snapshot, { stage, updated: context.capture, cutoff })
    )
      return { day, stage, state: "superseded" };
    throw Error("Concurrent archive update. Retry the edition.");
  }
  if (result.error) throw Error("Publication failed: " + result.error.code);
  return {
    day,
    stage,
    revision,
    events: snapshot.events.length,
    links: snapshot.articleLinks.length,
    coverageIssues: snapshot.issues.length,
    state: "published",
  };
}
