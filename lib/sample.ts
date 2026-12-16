import { dhakaDay, places, type Log, type NewsEvent } from "./atlas";
import { assessment, impactRubric } from "./impact-score.js";
export function sampleLog(day: string): Log | null {
  const today = dhakaDay(),
    offset = Math.round((Date.parse(today) - Date.parse(day)) / 86400000);
  if (offset < 0 || offset > 6) return null;
  const rows: [
    string | null,
    string,
    string,
    keyof typeof impactRubric,
    [number, number] | null,
  ][] = [
    [
      "sylhet",
      "চিকিৎসাকেন্দ্রে সেবা চালু",
      "নমুনায় এলাকাবাসী কাছেই চিকিৎসাসেবা পাচ্ছেন।",
      "major_benefit",
      [24.89, 91.87],
    ],
    [
      "khulna",
      "জলাবদ্ধতায় যাতায়াতে বাধা",
      "নমুনায় বাসিন্দাদের চলাচল ব্যাহত হয়েছে।",
      "hardship",
      null,
    ],
    [
      "dhaka",
      "গণপরিবহনে অতিরিক্ত যাত্রা",
      "যাত্রীদের অপেক্ষার সময় কমেছে।",
      "everyday_benefit",
      [23.81, 90.41],
    ],
    [
      "chattogram",
      "সড়ক মেরামতের কাজ",
      "কিছু পথে যাতায়াত সহজ হয়েছে, অন্য পথে সাময়িক ভোগান্তি আছে।",
      "two_sided",
      null,
    ],
    [
      "rajshahi",
      "পানির সরবরাহ ফিরেছে",
      "বাসিন্দারা আবার নিরাপদ পানি পাচ্ছেন।",
      "major_benefit",
      null,
    ],
    [
      "rangpur",
      "ফসলের ক্ষতির খবর",
      "চাষিদের আয়ের ক্ষতির তথ্য পাওয়া গেছে।",
      "serious_harm",
      null,
    ],
    [
      null,
      "সেবার নতুন সময়সূচি ঘোষণা",
      "মানুষের ওপর ফল এখনও জানা যায়নি।",
      "undetermined",
      null,
    ],
  ];
  const events: NewsEvent[] = rows
    .filter((_, i) => offset === 0 || i !== offset % 6)
    .map(([district, title, reason, tier, point], i) => ({
      id: "demo-" + i,
      topic:
        district === "sylhet"
          ? "স্বাস্থ্য"
          : district === "rangpur" || district === "khulna"
            ? "পরিবেশ"
            : district
              ? "জনজীবন"
              : "জাতীয়",
      title,
      reason,
      tier,
      ...assessment(tier),
      district,
      point,
      national: district === null,
      sources: [],
    }));
  events.push({
    id: "demo-world",
    topic: "আন্তর্জাতিক",
    title: "জলবায়ু সম্মেলনে উপকূলীয় শহরের জন্য নতুন তহবিল ঘোষণা",
    reason:
      "নমুনায় উপকূলের বাসিন্দাদের জন্য নিরাপদ আশ্রয়কেন্দ্র নির্মাণের অর্থ বরাদ্দ হয়েছে।",
    countries: ["JP", "KR"],
    importance: 85,
    tier: "major_benefit",
    ...assessment("major_benefit"),
    district: null,
    point: null,
    national: false,
    sources: [],
  });
  const cutoff =
    offset === 0 ? new Date().toISOString() : day + "T23:59:59+06:00";
  return {
    day,
    stage: offset === 0 ? "partial" : "full",
    cutoff,
    updated: cutoff,
    events,
    issues: [],
    weather: places.map(([id, name, lat, lon], i) => ({
      id,
      name,
      lat,
      lon,
      min: 16 + (i % 4),
      max: 24 + ((i + offset) % 7),
      rain: (i + offset) % 4 === 0 ? 8 : 0,
    })),
  };
}
