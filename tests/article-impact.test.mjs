import test from "node:test";
import assert from "node:assert/strict";
import { classifyArticles } from "../lib/article-impact.js";
import { appendLinks } from "../lib/link-store.js";
import { normalize } from "../lib/edition.js";
import { processArticles } from "../scripts/events.mjs";

const day = "2026-12-12";
const titles = [
  "সয়াবিন তেলের দাম কমেছে",
  "সড়কে আহত তিনজন",
  "একজন আহত, দুজন জীবিত উদ্ধার",
  "আজ সংসদের অধিবেশন",
  "দাম কমেছে কি?",
  "কেউ আহত হননি",
];
const links = titles.map((title, i) => ({
  url: "https://example.org/" + i,
  title,
  publishedAt: day + "T10:00:00Z",
  channel: i % 2 ? "feed" : "operator",
}));
test("all feed and operator links get a category without inventing events", () => {
  const snapshot = appendLinks(null, 0, day, links, day + "T11:00:00Z");
  assert.deepEqual(
    snapshot.articleLinks.map((a) => a.impact),
    ["positive", "negative", "mixed", "unknown", "unknown", "unknown"],
  );
  assert.equal(snapshot.events.length, 0);
  assert.deepEqual(normalize(snapshot).articleLinks, snapshot.articleLinks);
});
test("verified impacts supersede titles, merge opposing outcomes and reflect corrections", () => {
  const sources = [{ url: links[0].url }];
  const event = { day, id: "1", tier: "hardship", sources };
  const run = (events) => classifyArticles([links[0]], events, day)[0].impact;
  assert.equal(run([event]), "negative");
  assert.equal(
    run([event, { ...event, id: "2", tier: "lifesaving" }]),
    "mixed",
  );
  assert.equal(run([{ ...event, disputed: true }]), "unknown");
  assert.equal(run([{ ...event, tier: "everyday_benefit" }]), "positive");
  const other = {
    ...links[0],
    events: [{ day: "2026-12-11", id: "7", impact: "negative" }],
  };
  assert.equal(classifyArticles([other], [], day)[0].impact, "negative");
});
test("report analysis only accepts a known tier and a quote from the same report", async (t) => {
  const articles = links.map((link) => ({
    ...link,
    text: "একজন আহত, দুজন জীবিত উদ্ধার",
  }));
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      result: {
        response: {
          events: [],
          reports: [
            { index: 0, tier: "two_sided", quote: "একজন আহত, দুজন জীবিত উদ্ধার" },
            {
              index: 1,
              tier: "everyday_benefit",
              quote: "not in this article",
            },
            { index: 2, tier: "invalid", quote: "আজ নতুন সেতু চালু হয়েছে" },
          ],
        },
      },
    }),
  );
  const result = await processArticles(articles, day, [], [], []);
  assert.deepEqual(result.reports, [
    { url: articles[0].url, tier: "two_sided" },
  ]);
  assert.equal(
    classifyArticles([
      { ...articles[0], reportTier: result.reports[0].tier },
    ])[0].impact,
    "mixed",
  );
});
