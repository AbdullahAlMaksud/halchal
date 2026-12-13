import {
  prepareEdition,
  readFeeds,
  readMarket,
  verifyBatch,
  recentEvents,
  linkRecords,
  writeRelated,
  discoverMore,
  publish,
} from "./steps.js";
export async function runEdition(day, stage, capture) {
  "use workflow";
  const context = await prepareEdition(day, stage, capture);
  if (context.skip) return { day, stage, state: "superseded" };
  const previous = context.old?.articleLinks ?? [];
  const [{ news, conditions }, related] = await Promise.all([
    readFeeds(
      day,
      stage,
      capture,
      context.cutoff,
      previous.filter((a) => !a.channel || a.reviewed).map((a) => a.url),
    ),
    recentEvents(day),
  ]);
  const current = context.old?.events ?? [];
  let events = [...current, ...related];
  const issues = [...news.issues, ...conditions.issues];
  const initial = await linkRecords(news.articles, events, day);
  const collected = await publish(
    day,
    stage,
    context,
    news.reports,
    conditions,
    initial.links,
    current,
    issues,
    "collected",
    initial.prices,
  );
  if (collected.state === "superseded") return collected;
  const reviewed = previous.map((a) => a.reviewed).filter(Boolean);
  const articles = [...news.articles];
  const reportTiers = [];
  let partial = false;
  for (let round = 0; round < 2; round++) {
    const offset = round ? articles.length : 0;
    if (round) {
      const extra = await discoverMore(
        day,
        context.cutoff,
        events.filter((e) => e.day === day),
        articles.map((a) => a.url),
      );
      issues.push(...extra.issues);
      articles.push(...extra.articles);
    }
    for (let i = offset; i < articles.length; i += 6) {
      const result = await verifyBatch(
        articles.slice(i, i + 6),
        day,
        events,
        capture,
        reviewed,
      );
      events = result.events;
      reportTiers.push(...(result.reports ?? []));
      reviewed.push(...result.reviewed);
      if (result.issues.length) partial = true;
      issues.push(...result.issues);
    }
  }
  await writeRelated(day, related, events, capture);
  const [final, prices] = await Promise.all([
    linkRecords(articles, events, day, reviewed, reportTiers),
    readMarket(day, stage, capture, !!context.old?.prices?.length),
  ]);
  return publish(
    day,
    stage,
    { ...context, revision: collected.revision },
    news.reports,
    conditions,
    final.links,
    events,
    issues,
    partial ? "partial" : "complete",
    [...final.prices, ...prices],
  );
}
