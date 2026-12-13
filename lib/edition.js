import { classifyArticles } from "./article-impact.js";
// Shared between the worker, the migration and the public read model.
import { assessment, hasTier } from "./impact-score.js";
export function dateInZone(instant, zone = "Asia/Dhaka") {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(instant));
}
export function idsOf(event) {
  return event.countries?.length
    ? event.countries
    : event.districts?.length
      ? event.districts
      : event.district
        ? [event.district]
        : [];
}
export function regionOf(event) {
  return event.global || event.countries?.length ? "world" : "bd";
}
export const topics = [
  "জাতীয়",
  "অর্থনীতি",
  "জনজীবন",
  "পরিবেশ",
  "স্বাস্থ্য",
  "শিক্ষা",
  "আন্তর্জাতিক",
  "বিজ্ঞান",
  "ক্রীড়া",
  "সংস্কৃতি",
  "অন্যান্য",
];
export function ranked(events) {
  const remaining = [...events],
    result = [],
    seen = new Map();
  const priority = (e) =>
    (e.importance ?? 50) - Math.min(3, seen.get(e.topic) ?? 0) * 12;
  while (remaining.length && result.length < 12) {
    remaining.sort((a, b) => priority(b) - priority(a));
    const e = remaining.shift();
    result.push(e);
    if (e.topic) seen.set(e.topic, 1 + (seen.get(e.topic) || 0));
  }
  return [...result, ...remaining];
}
export function combineLinks(...sets) {
  const unique = new Map();
  for (const a of sets.flat()) {
    if (!a?.url) continue;
    const old = unique.get(a.url);
    unique.set(a.url, {
      ...old,
      ...a,
      title: a.title || old?.title || a.publisher,
      collectedAt: old?.collectedAt || a.collectedAt || null,
      publishedAt: old?.publishedAt || a.publishedAt || null,
      events: [
        ...new Map(
          [...(old?.events || []), ...(a.events || [])].map((x) => [
            x.day + "|" + x.id,
            x,
          ]),
        ).values(),
      ],
    });
  }
  return [...unique.values()];
}
export function normalize(snapshot) {
  const day = snapshot.day;
  const events = snapshot.events.map((e) => ({
    ...e,
    day,
    districts: e.districts ?? (e.district ? [e.district] : []),
    countries: e.countries ?? [],
    history: e.history ?? [],
    ...(hasTier(e.tier) ? assessment(e.tier) : {}),
  }));
  const related = new Map();
  for (const event of events)
    for (const s of event.sources) {
      const list = related.get(s.url) || [];
      list.push({ id: event.id, day, title: event.title });
      related.set(s.url, list);
    }
  const articleLinks = combineLinks(
    snapshot.articleLinks ?? [],
    snapshot.version === 2
      ? []
      : events.flatMap((e) =>
          e.sources.map((s) => ({ url: s.url, publisher: s.publisher })),
        ),
  ).map((a) => ({
    ...a,
    events: [
      ...new Map(
        [...(a.events || []), ...(related.get(a.url) || [])].map((x) => [
          x.day + "|" + x.id,
          x,
        ]),
      ).values(),
    ],
  }));
  return {
    ...snapshot,
    version: 2,
    events,
    articleLinks: classifyArticles(articleLinks, events, day),
    prices: snapshot.prices ?? [],
  };
}
export function migrate(snapshot) {
  if (snapshot.version === 2) return snapshot;
  return { ...normalize(snapshot), original: snapshot };
}
