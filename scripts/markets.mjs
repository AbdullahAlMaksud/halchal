import products from "../lib/products.json" with { type: "json" };
import { dateInZone } from "../lib/edition.js";
export const markets = {
  dhaka: ["1|ঢাকা", "1|ঢাকা ", "178|ঢাকা সদর ", "255|ঢাকা সদর "],
  mymensingh: [
    "1|ঢাকা",
    "4|ময়মনসিংহ  ",
    "185|ময়মনসিংহ সদর",
    "274|ময়মনসিংহ সদর",
  ],
  khulna: ["2|খুলনা ", "22|খুলনা ", "232|খুলনা সদর ", "334|খুলনা সদর "],
  rajshahi: [
    "3|রাজশাহী",
    "40|রাজশাহি ",
    "282|রাজশাহি সদর ",
    "396|রাজশাহী সদর ",
  ],
  rangpur: ["8|রংপুর", "41|রংপুর ", "283|রংপুর সদর ", "401|রংপুর সদর "],
  barishal: ["4|বরিশাল ", "45|বরিশাল", "297|বরিশাল সদর ", "419|বরিশাল সদর "],
  chattogram: [
    "5|চট্টগ্রাম ",
    "53|চট্টগ্রাম ",
    "318|চট্টগ্রাম সদর ",
    "444|চট্টগ্রাম সদর ",
  ],
  sylhet: ["6|সিলেট", "69|সিলেট", "354|সিলেট সদর", "500|সিলেট সদর"],
};
const patterns = {
  rice: /মাঝারি.*চাল|চাল.*মাঝারি|ব্রি ধান.*মাঝারি/,
  flour: /খোলা.*আটা|আটা.*খোলা/,
  oil: /খোলা.*সয়াবিন|সয়াবিন.*খোলা/,
  lentil: /মসুর.*মোটা|মোটা.*মসুর/,
  sugar: /খোলা.*চিনি|চিনি.*খোলা/,
  egg: /ফার্ম.*ডিম|ডিম.*ফার্ম|খামার.*ডিম|ডিম.*খামার/,
  chicken: /ব্র(?:য়|য়|ই)(?:ে)?লা?র/,
  beef: /গরুর? ?মাংস|মাংস.*গরু/,
  potato: /^আলু(?:$|\s|-|\()/,
  onion: /দেশি.*পেঁয়াজ|পেঁয়াজ.*দেশি/,
  garlic: /দেশি.*রসুন|রসুন.*দেশি/,
  chilli: /কাঁচা ?মরিচ/,
};
const endpoint = "https://market.dam.gov.bd/market_daily_price_report";
const clean = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&nbsp;|<[^>]*>/g, " ")
    .normalize("NFC")
    .replace(/দেশী/g, "দেশি")
    .replace(/[০-৯]/g, (n) => "০১২৩৪৫৬৭৮৯".indexOf(n))
    .replace(/\s+/g, " ")
    .trim();
export function priceRow(
  city,
  day,
  label,
  unit,
  raw,
  source = endpoint,
  official = true,
) {
  const name = clean(label);
  const p = products.find((p) => patterns[p.id].test(name));
  const u = clean(unit).replace(/^প্রতি\s*/, "");
  const parts = clean(raw)
    .replace(/টাকা|৳/g, "")
    .trim()
    .match(/^(\d+(?:\.\d+)?)(?:\s*(?:[-–—]|থেকে)\s*(\d+(?:\.\d+)?))?$/);
  if (
    !parts ||
    !p ||
    /মিষ্টি আলু|আলু বোখারা|সিদ্ধ ডিম|হিমায়িত|বোতল|প্যাকেট/.test(name)
  )
    return;
  const divisor =
    p.id === "egg"
      ? { পিস: 1, টি: 1, হালি: 4, ডজন: 12, "৪টি": 4, "4টি": 4, "4 টি": 4 }[u]
      : u === p.unit || (p.unit === "কেজি" && u === "কেজি.")
        ? 1
        : 0;
  const lo = +parts[1],
    hi = +(parts[2] || parts[1]);
  if (
    !Number.isFinite(divisor) ||
    !divisor ||
    lo <= 0 ||
    hi < lo ||
    hi > 100000 ||
    !markets[city]
  )
    return;
  return {
    city,
    day,
    product: p.id,
    market: markets[city][3].split("|")[1].trim(),
    unit: p.unit,
    originalUnit: u,
    original: [lo, hi],
    min: lo / divisor,
    max: hi / divisor,
    source,
    official,
  };
}
export function parseReport(html, city, day) {
  const sheet = html.slice(Math.max(0, html.lastIndexOf("</form>")));
  const header = clean(sheet.split("<table")[0]);
  const date = day.split("-").reverse().join("/");
  if (
    !header.includes(date) ||
    !header.includes(clean(markets[city][3].split("|")[1])) ||
    !clean(sheet).includes("খুচরা")
  )
    return [];
  const rows = [];
  for (const [, tr] of sheet.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...tr.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((m) =>
      clean(m[1]),
    );
    if (cells.length < 3) continue;
    const result = priceRow(
      city,
      day,
      cells.slice(0, -2).join(" "),
      cells.at(-2),
      cells.at(-1),
    );
    if (result) rows.push(result);
  }
  return rows;
}
export async function officialPrices(city, day) {
  const signal = AbortSignal.timeout(48000);
  const first = await fetch(endpoint, { signal, redirect: "error" });
  if (!first.ok) throw Error("DAM " + first.status);
  const token = (await first.text()).match(
    /id="token"[^>]*value="([^"]+)"/,
  )?.[1];
  if (!token) throw Error("DAM form unavailable");
  const body = new URLSearchParams({
    date: day,
    filter: "Generate Report",
    csrf_webspice_tkn: token,
    "PriceType_id[]": "4",
  });
  ["Division", "District", "Subdistrict", "Market"].forEach((k, i) =>
    body.append(k + "_id[]", markets[city][i]),
  );
  const cookie = first.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  const report = await fetch(endpoint, {
    method: "POST",
    body,
    headers: { cookie, referer: endpoint },
    redirect: "error",
    signal,
  });
  if (!report.ok) throw Error("DAM " + report.status);
  return parseReport(await report.text(), city, day);
}
export function pressPrices(articles, day) {
  const results = [];
  for (const a of articles) {
    if (!a.publishedAt || dateInZone(a.publishedAt) !== day) continue;
    const text = clean(a.title + " " + a.text);
    for (const [city, fields] of Object.entries(markets)) {
      const marker = clean(fields[3].split("|")[1]);
      for (const sentence of text.split(/[।\n]/)) {
        if (
          !sentence.includes(marker) ||
          !sentence.includes("খুচরা") ||
          /পাইকার|গতকাল|আগের|গত সপ্তাহ/.test(sentence)
        )
          continue;
        const [y, m, d] = day.split("-");
        const month =
          "জানুয়ারি ফেব্রুয়ারি মার্চ এপ্রিল মে জুন জুলাই আগস্ট সেপ্টেম্বর অক্টোবর নভেম্বর ডিসেম্বর"
            .normalize("NFC")
            .split(" ")[+m - 1];
        if (
          !sentence.includes("আজ ") &&
          !sentence.includes(+d + " " + month) &&
          !sentence.includes([d, m, y].join("/"))
        )
          continue;
        for (const pair of sentence.split(/[,;]/)) {
          const match = pair.match(
            /(.{1,60}?)\s*(?:প্রতি\s*)?(কেজি|লিটার|হালি|ডজন|পিস)(?:তে|র|দর)?\s*(?:দাম|দর)?\s*[:\-]?\s*(\d+(?:\.\d+)?(?:\s*(?:[-–]|থেকে)\s*\d+)?)\s*টাকা/,
          );
          if (match) {
            const p = priceRow(
              city,
              day,
              match[1].replace(/^.*খুচরা\s*/, ""),
              match[2],
              match[3],
              a.url,
              false,
            );
            if (p) results.push(p);
          }
        }
      }
    }
  }
  return results;
}
// Prefer exact products before alternate varieties, then the ministry's retail report.
function priority(p) {
  return (
    (p.alternative ? 0 : 4) +
    (p.official ? 2 : 0) +
    (p.provider === "moa" ? 1 : 0)
  );
}
export function mergePrices(...groups) {
  const data = new Map();
  for (const p of groups.flat()) {
    const key = [p.city, p.product, p.day].join("|");
    if (!data.has(key) || priority(p) >= priority(data.get(key)))
      data.set(key, p);
  }
  return [...data.values()];
}
