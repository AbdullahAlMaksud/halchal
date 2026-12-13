import test from "node:test";
import assert from "node:assert/strict";
import { operatorLink, collectHeadlines } from "../scripts/sources.mjs";
import { appendLinks } from "../lib/link-store.js";
import { normalize } from "../lib/edition.js";
const day = "2026-12-13",
  capture = day + "T10:00:00Z";
const data = {
  title: "খবর",
  url: "https://www.dhakapost.com/country/123?utm_source=news#share",
  publishedAt: day + "T00:05",
};
test("operators submit public links for their actual Dhaka publication day", () => {
  const a = operatorLink(data, new Date(capture));
  assert.equal(a.url, "https://www.dhakapost.com/country/123");
  assert.equal(a.publishedAt, "2026-12-12T18:05:00.000Z");
  assert.equal(a.channel, "operator");
  for (const change of [
    { publishedAt: "2026-02-31T01:01" },
    { publishedAt: day + "T17:10" },
    { title: " " },
    { url: "https://www.dhakapost.com.evil.example/fake" },
    { url: "javascript:alert(1)" },
    { url: "https://www.dhakapost.com/login" },
  ])
    assert.equal(operatorLink({ ...data, ...change }, new Date(capture)), null);
});
test("link-only updates preserve full edition, evidence, timestamps and revision ancestry", () => {
  const a = operatorLink(data, new Date(capture));
  const old = normalize({
    day,
    version: 2,
    stage: "full",
    events: [],
    articleLinks: [],
    weather: [],
    updated: capture,
  });
  const one = appendLinks(old, 3, day, [a, a], capture);
  assert.equal(one.articleLinks.length, 1);
  assert.equal(appendLinks(one, 4, day, [a], capture), null);
  assert.equal(appendLinks(old, 3, "2026-12-12", [a], capture), null);
  const two = appendLinks(one, 4, day, [{ ...a, url: a.url + "4" }], capture);
  assert.equal(two.linkBase, 3);
  assert.equal(two.linkRevision, 5);
  assert.equal(two.stage, "full");
  assert.equal(two.updated, capture);
  assert.deepEqual(two.events, []);
});
test("rapid feeds store headlines without visiting articles, keep only allowed URLs in the date window", async (t) => {
  const host = "www.banglatribune.com";
  const seen = [];
  t.mock.method(globalThis, "fetch", async (link) => {
    const url = new URL(link);
    seen.push(url.pathname);
    if (url.hostname !== host) return new Response("", { status: 403 });
    if (url.pathname === "/robots.txt")
      return new Response("User-agent: *\nDisallow: /blocked");
    return new Response(
      "<urlset>" +
        ["ok", "ok", "blocked", "future"]
          .map(
            (path) =>
              "<url><loc>https://" +
              host +
              "/" +
              path +
              "</loc><news:publication_date>" +
              day +
              (path === "future" ? "T11:00:00Z" : "T09:00:00Z") +
              "</news:publication_date><news:title>খবর</news:title></url>",
          )
          .join("") +
        "</urlset>",
    );
  });
  const { links, failed } = await collectHeadlines(day, capture);
  assert.equal(failed.length, 2);
  assert.equal(links.length, 1);
  assert.equal(links[0].channel, "feed");
  assert.deepEqual(links[0].events, []);
  assert.ok(!seen.includes("/ok"));
});
