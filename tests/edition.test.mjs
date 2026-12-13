import test from "node:test";
import assert from "node:assert/strict";
import {
  dateInZone,
  idsOf,
  migrate,
  normalize,
  ranked,
  regionOf,
} from "../lib/edition.js";
import { validateCandidate, mergeEvent } from "../scripts/events.mjs";
import {
  markets,
  mergePrices,
  parseReport,
  pressPrices,
  priceRow,
} from "../scripts/markets.mjs";
import products from "../lib/products.json" with { type: "json" };
import { linkRecords } from "../workflows/steps.js";
const day = "2026-12-12";
const src = (n) => ({
  url: "https://news.example/" + n,
  publisher: "paper" + n,
  title: "আলুর বাজার",
  publishedAt: day + "T01:30:00Z",
});
const event = {
  id: "rain",
  day,
  title: "বৃষ্টি",
  tier: "hardship",
  reason: "রাস্তায় পানি",
  districts: ["dhaka", "khulna", "rajshahi"],
  sources: [1, 2, 3, 4, 5].map(src),
};
test("one event across three districts, five URLs, shared report, unrelated report and immutable legacy snapshot", () => {
  const old = {
    day,
    events: [event],
    articleLinks: [...event.sources, src(1)],
  };
  const next = migrate(old);
  assert.equal(next.events.length, 1);
  assert.equal(idsOf(next.events[0]).length, 3);
  assert.equal(next.articleLinks.length, 5);
  assert.deepEqual(next.original, old);
  assert.deepEqual(migrate(next), next);
  const joint = normalize({
    ...next,
    events: [event, { ...event, id: "other", sources: [src(2)] }],
    articleLinks: [...next.articleLinks, src(6)],
  });
  assert.equal(joint.articleLinks[1].events.length, 2);
  assert.equal(joint.articleLinks[5].events.length, 0);
  assert.deepEqual(normalize(joint), joint);
});
test("Tokyo midnight and later publication have distinct dates", async () => {
  const occurredAt = "2026-12-12T15:01:00Z",
    publishedAt = "2026-12-14T03:40:00Z";
  assert.equal(dateInZone(occurredAt), day);
  const text = "টোকিওতে রাত বারোটার এক মিনিটে";
  const a = { ...src(2), text, publishedAt };
  const c = {
    ...event,
    districts: [],
    countries: ["JP"],
    occurredAt,
    timeZone: "Asia/Tokyo",
    day: "2026-12-13",
    evidence: [{ index: 0, quote: text }],
  };
  const verify = (o) =>
    validateCandidate(o, [a], "2026-12-14", [], [], [], { crossDay: true });
  const result = verify(c);
  assert.equal(regionOf(result), "world");
  assert.equal(verify({ ...c, day }), null);
  assert.equal(verify({ ...c, countries: ["XY"] }), null);
  assert.equal((await linkRecords([a], [result], c.day)).links.length, 0);
  const link = (await linkRecords([a], [result], "2026-12-14")).links[0];
  assert.equal(link.events[0].day, c.day);
  assert.equal(link.publishedAt, publishedAt);
});
test("conflict retains old facts, copied reports do not confirm, independent confirmation writes one revision", () => {
  const correction = {
    ...event,
    title: "নতুন তথ্য",
    correction: "সংখ্যা সংশোধন",
    checkedAt: "2026-12-14T03:40:00Z",
  };
  const change = (base, n, origin, direct = false, conflict = false) =>
    mergeEvent([base], {
      ...correction,
      conflict,
      sources: [{ ...src(n), origin, direct, independent: true }],
    })[0];
  const disputed = change(event, 6, "wire");
  assert.equal(disputed.title, event.title);
  assert.equal(disputed.disputed, true);
  const copy = change(disputed, 7, "wire");
  assert.equal(copy.title, event.title);
  const updated = change(copy, 8, "other");
  assert.equal(updated.history.length, 1);
  assert.equal(updated.history[0].previous.title, event.title);
  assert.equal(updated.title, correction.title);
  assert.equal(updated.disputed, false);
  assert.equal(change(event, 9, "authority", true, true).title, event.title);
  assert.equal(change(event, 9, "authority", true).history.length, 1);
});
test("topic diversity can elevate a different desk regardless of impact", () => {
  const a = [
    { topic: "A", importance: 98 },
    { topic: "A", importance: 97 },
    { topic: "B", importance: 91 },
  ];
  assert.deepEqual(ranked(a), [a[0], a[2], a[1]]);
});
test("8 cities, 12 retail products, exact market date, original unit, press fallback and official precedence", () => {
  assert.equal(Object.keys(markets).length * products.length, 96);
  for (const p of products)
    assert.equal(
      priceRow("dhaka", day, p.name, p.unit, "১০")?.product,
      p.id,
      p.name,
    );
  const report =
    "ঢাকা সদর ১২/১২/২০২৬ <table>খুচরা<tr><td>ফার্মের ডিম</td><td>হালি</td><td>৪০-৪৪</td></tr></table>";
  const rows = parseReport(report, "dhaka", day);
  assert.equal(rows[0].min, 10);
  assert.equal(rows[0].max, 11);
  assert.equal(rows[0].originalUnit, "হালি");
  assert.deepEqual(parseReport(report, "dhaka", "2026-12-11"), []);
  assert.deepEqual(parseReport(report, "sylhet", day), []);
  assert.equal(priceRow("dhaka", day, "আলু", "কেজি", "৫০-৪৮"), undefined);
  assert.equal(priceRow("dhaka", day, "প্যাকেট আটা", "কেজি", "৫০"), undefined);
  const article = {
    ...src(2),
    text: "আজ ঢাকা সদর বাজারে খুচরা ফার্মের ডিম হালি ৪৮ টাকা।",
  };
  const fallback = pressPrices([article], day);
  assert.equal(fallback[0].min, 12);
  assert.equal(mergePrices(rows, fallback)[0].max, 11);
  assert.equal(mergePrices(fallback, rows)[0].max, 11);
  assert.equal(pressPrices([article], "2026-12-13").length, 0);
});
test("world borders close without crossing the entire viewport at the antimeridian", async () => {
  const { readFile } = await import("node:fs/promises");
  const map = JSON.parse(
    await readFile(new URL("../public/world.geojson", import.meta.url), "utf8"),
  );
  assert.equal(map.features.length, 235);
  for (const f of map.features) {
    const g = f.geometry;
    for (const polygon of g.type === "Polygon"
      ? [g.coordinates]
      : g.coordinates)
      for (const ring of polygon) {
        assert.deepEqual(ring[0], ring.at(-1));
        assert.ok(ring.length >= 4);
        assert.ok(
          ring.every(([x], i) => !i || Math.abs(x - ring[i - 1][0]) <= 180),
          f.properties.id,
        );
      }
  }
});
