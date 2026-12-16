import { type Impact, type Log, type NewsEvent } from "./atlas";
import { regionOf, ranked } from "./edition.js";

export type Scope = "all" | "bd" | "world";
export type Tone = "all" | "positive" | "negative";
export type Article = NonNullable<Log["articleLinks"]>[number];
export type Headline = {
  title: string;
  topic: string;
  publisher?: string;
  time?: string | null;
  event?: NewsEvent;
  article?: Article;
};

const desks = [
  [
    /^(international(-news)?|world(-news)?|global|middle-east|asia|america|europe|india|pakistan|africa|probash)$/,
    "world",
  ],
  [
    /^(national|country(-news)?|bangladesh|district|dhaka|city|saradesh|bangladesh-news|capital|sara-bangla|samagrabangladesh)$/,
    "bd",
  ],
] as const;
const sections = [
  [/sports?|football|cricket|খেলা|ক্রিকেট|ফুটবল|আইপিএল/, "ক্রীড়া"],
  [/business|econom|trade|market|অর্থনীতি|বাণিজ্য|ব্যাংক|শেয়ার/, "অর্থনীতি"],
  [/health|চিকিৎসা|স্বাস্থ্য/, "স্বাস্থ্য"],
  [/tech|science|প্রযুক্তি|বিজ্ঞান/, "বিজ্ঞান"],
  [/environment|climate|weather|পরিবেশ|বন্যা|আবহাওয়া/, "পরিবেশ"],
  [/education|শিক্ষা|বিশ্ববিদ্যালয়/, "শিক্ষা"],
  [/culture|entertainment|বিনোদন|সিনেমা/, "সংস্কৃতি"],
  [/politics|রাজনীতি/, "রাজনীতি"],
] as const;
const pathOf = (article: Article) =>
  article.url.split("/").slice(3, 6).join("/").toLowerCase();

export function articleTopic(article: Article) {
  const path = pathOf(article);
  const match = sections.find(([re]) =>
    re.test(path + " " + article.title.normalize()),
  );
  if (match) return match[1];
  return desk(article) === "world"
    ? "আন্তর্জাতিক"
    : desk(article) === "bd"
      ? "জাতীয়"
      : "অন্যান্য";
}

function desk(article: Article) {
  const parts = pathOf(article).split("/");
  return desks.find(([re]) => parts.some((slug) => re.test(slug)))?.[1];
}

// Event geography has priority. A publisher's desk only groups unlinked
// headlines and never assigns a location on the map.
export function filterEdition(log: Log, scope: Scope, tone: Tone): Log {
  if (tone === "all" && scope === "all") return log;
  const byURL = new Map<string, NewsEvent>();
  const byId = new Map(log.events.map((e) => [e.id, e]));
  for (const item of log.events)
    for (const s of item.sources) byURL.set(s.url, item);
  const matches = (e: NewsEvent) =>
    (scope === "all" || regionOf(e) === scope) &&
    (tone === "all" || (!e.disputed && e.impact === tone));
  const events = log.events.filter(matches);
  const articleLinks = log.articleLinks?.flatMap((a) => {
    if (tone !== "all" && a.impact !== tone) return [];
    const linked = byURL.get(a.url);
    const refs = a.events?.filter((ref) => byId.has(ref.id)) ?? [];
    const relevant = refs.filter((ref) => matches(byId.get(ref.id)!));
    if (
      scope !== "all" &&
      !relevant.length &&
      (linked ? !matches(linked) : refs.length || desk(a) !== scope)
    )
      return [];
    return [{ ...a, events: relevant }];
  });
  return { ...log, events, articleLinks };
}

export function headlines(log: Log, impact: Impact | "all", topic: string) {
  const matches = (v?: Impact) =>
    impact === "all" || (v ?? "unknown") === impact;
  const events: NewsEvent[] = ranked(
    log.events.filter(
      (e) => matches(e.impact) && (!topic || (e.topic || "অন্যান্য") === topic),
    ),
  );
  const leads: Headline[] = events.map((event) => ({
    event,
    title: event.title,
    topic: event.topic || "অন্যান্য",
    publisher: event.sources[0]?.publisher,
    time: event.sources[0]?.publishedAt ?? event.occurredAt,
  }));
  const sources = new Set(events.flatMap((e) => e.sources.map((s) => s.url)));
  const titles = new Set(events.map((e) => e.title.normalize()));
  const recent: Headline[] = [];
  const links = (log.articleLinks ?? [])
    .filter((a) => matches(a.impact) && (!topic || articleTopic(a) === topic))
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  for (const article of links) {
    const key = article.title.normalize();
    if (sources.has(article.url) || titles.has(key)) continue;
    const category = articleTopic(article);
    titles.add(key);
    recent.push({
      article,
      title: article.title,
      topic: category,
      publisher: article.publisher,
      time: article.publishedAt,
    });
  }
  return { leads, recent, selection: { ...log, events, articleLinks: links } };
}

export function illustration({ title, topic }: Headline) {
  if (/আদালত|মামলা|বিচার|আইনজীবী/.test(title)) return "law";
  if (/বাণিজ্য চুক্তি|আমদানি|রপ্তানি|জাহাজ|বন্দর/.test(title)) return "trade";
  if (/বিমান|ফ্লাইট|অভিবাসন|শরণার্থী/.test(title)) return "skyline";
  if (/সড়ক|সড়ক|যানজট|পরিবহন|গাড়ি|যান চলাচল/.test(title)) return "city";
  if (/জলবায়ু|জলবায়ু|বনাঞ্চল|বন্যা|ঘূর্ণিঝড়/.test(title)) return "nature";
  if (/চিকিৎসা|থেরাপি|হাসপাতাল/.test(title) || topic === "স্বাস্থ্য")
    return "science";
  if (/ক্রিকেট|আইপিএল|ওয়ানডে|উইকেট/.test(title.normalize())) return "cricket";
  if (/কূটনীত|কমান্ডার|দূতাবাস|জাতিসংঘ|পররাষ্ট্র|সম্মেলন/.test(title)) return "flags";
  switch (topic.normalize()) {
    case "জাতীয়".normalize():
    case "রাজনীতি":
      return "bangladesh";
    case "অর্থনীতি":
      return "trade";
    case "জনজীবন":
      return "city";
    case "পরিবেশ":
      return "nature";
    case "শিক্ষা":
    case "সংস্কৃতি":
      return "books";
    case "ক্রীড়া".normalize():
      return "football";
    case "বিজ্ঞান":
      return "tech";
    case "আন্তর্জাতিক":
      return "world";
    default:
      return "skyline";
  }
}
