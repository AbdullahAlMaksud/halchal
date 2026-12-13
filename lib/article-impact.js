import { assessment, hasTier } from "./impact-score.js";

// Titles describe reports, not verified events. Only explicit outcomes count.
const good = new RegExp(
  /সুস্থ হয়ে ফির|সুস্থ হয়ে উঠ|প্রাণে বাঁচ|জীবিত উদ্ধার(?!ে)|অক্ষত উদ্ধার(?!ে)|প্রাণ রক্ষা|বেকারত্ব কম|মূল্যস্ফীতি কম|দাম কমেছে|দাম কমল|দাম কমলো|দাম কমে গেল|ভাড়া কমেছে|ভাড়া কমল|বৃত্তি পেল|পদক পেল|পুরস্কার পেল|পুরস্কার জিত|কর্মসংস্থান হয়েছে|অনুদান পেল|ক্ষতিপূরণ পেল|বিনা মূল্যে পেল|বিনামূল্যে চিকিৎসা পেল|চিকিৎসা পেল|যান চলাচল শুরু|জনসাধারণের জন্য খুলে|যানজট কমেছে|সংকট কাটল|চালু হলো|চালু হল|আয় বেড়েছে|দারিদ্র্য কমেছে|সুস্থ হয়ে বাড়ি|বেকারত্বের হার কমেছে|\b(?:rescued|recovers|wins? (?:award|title|medal)|inflation (?:falls|eases)|exports? (?:rise|grow))\b|স্বর্ণ জিত|স্বর্ণপদক পেল|শিরোপা জিত|সেবা চালু|যান চলাচল স্বাভাবিক|বিদ্যুৎ ফির|রপ্তানি বেড়েছে|রপ্তানি বাড়ল|রেমিট্যান্স বেড়েছে|recovered safely|rescued alive|services? restored|wins? gold|prices? (?:drop|fall)/iu.source.normalize(
    "NFC",
  ),
  "iu",
);
const bad = new RegExp(
  /নিহত|আহত|অগ্নিকাণ্ডে|পুড়ে গেছে|দুর্ঘটনায়|নিহতের|খুন|হত্যা(?!র (?:বিচার|রায়|মামলা))|কুপিয়ে|ভোগান্তি|দুর্ভোগ|ক্ষতির মুখে|চাকরি হারাল|বাস্তুহারা|পানির সংকট|খাদ্যসংকট|কারখানা বন্ধ|মূল্যবৃদ্ধি|ধসে পড়|লাশ উদ্ধার|মরদেহ উদ্ধার|দেউলিয়া|প্রাণহানি|প্রাণ হারাল|মারা গে|মারা যাও|মারা যান|মৃত্যু(?!দণ্ড|বার্ষিকী|ঝুঁকি|হার)|ক্ষতিগ্রস্ত|ক্ষয়ক্ষতি|গৃহহীন|নিখোঁজ|ধর্ষণের শিকার|পুড়ে ছাই|দাম বেড়েছে|দাম বাড়ল|দাম বাড়লো|মূল্যস্ফীতি বেড়েছে|যান চলাচল বন্ধ|বন্যায় প্লাবিত|পানিবন্দি|বিদ্যুৎ বিচ্ছিন্ন|সংঘর্ষে|\b(?:fatal|fire destroys|burnt|wounded|slain|dead|killed|injured|flooded|displaced|loses? jobs?|crash kills|suffers? losses|murdered|inflation (?:rises|climbs)|dies|died|displaced|destroyed|prices? (?:rise|surge))\b/iu.source.normalize(
    "NFC",
  ),
  "iu",
);
const tentative = new RegExp(
  /[?？]|হতে পারে|হওয়ার আশঙ্কা|হয়নি|হয় নাই|গুজব|চেষ্টা চলছে|ঘটেনি|হয়নি|হয় না|হননি|হবেন না|খবরটি মিথ্যা|এড়াতে|অস্বীকার|নয়(?:\s|$)|ভুয়া|কেউ হতাহত|কেউ আহত হননি|প্রতিরোধ|\b(?:no|not|denies|might|may|fake|risk of)\b/iu.source.normalize(
    "NFC",
  ),
  "iu",
);
export function eventImpact(event) {
  if (!event || event.disputed) return "unknown";
  if (hasTier(event.tier)) return assessment(event.tier).impact;
  return ["positive", "negative", "mixed"].includes(event.impact)
    ? event.impact
    : "unknown";
}
export function classifyArticles(articles, events = [], day = "") {
  const byId = new Map(),
    byUrl = new Map();
  for (const event of events) {
    const impact = eventImpact(event);
    byId.set((event.day || day) + "|" + event.id, impact);
    for (const source of event.sources || []) {
      const list = byUrl.get(source.url) || [];
      list.push(impact);
      byUrl.set(source.url, list);
    }
  }
  return articles.map((article) => {
    const linked = new Set(byUrl.get(article.url) || []);
    for (const ref of article.events || []) {
      const value = byId.get((ref.day || day) + "|" + ref.id) ?? ref.impact;
      if (["positive", "negative", "mixed", "unknown"].includes(value))
        linked.add(value);
    }
    if (linked.size) {
      const impact =
        linked.has("mixed") ||
        (linked.has("positive") && linked.has("negative"))
          ? "mixed"
          : linked.has("positive")
            ? "positive"
            : linked.has("negative")
              ? "negative"
              : "unknown";
      return { ...article, impact, impactBasis: "event" };
    }
    if (hasTier(article.reportTier))
      return {
        ...article,
        impact: assessment(article.reportTier).impact,
        impactBasis: "article",
      };
    const title = (article.title || "").normalize("NFC");
    const clear = !tentative.test(title);
    const pos = clear && good.test(title),
      neg = clear && bad.test(title);
    const impact =
      pos && neg ? "mixed" : pos ? "positive" : neg ? "negative" : "unknown";
    return {
      ...article,
      impact,
      impactBasis: pos || neg ? "headline" : "unknown",
    };
  });
}
