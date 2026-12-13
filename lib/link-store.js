import { classifyArticles } from "./article-impact.js";
import { createClient } from "@supabase/supabase-js";
import { dateInZone, combineLinks, migrate } from "./edition.js";
import { collectHeadlines } from "../scripts/sources.mjs";
function database() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
export function appendLinks(old, revision, day, links, capture) {
  const current = old
    ? migrate(old)
    : {
        day,
        version: 2,
        stage: "partial",
        updated: capture,
        cutoff: capture,
        articleLinks: [],
        events: [],
        weather: [],
        prices: [],
        issues: [],
        sourceReports: [],
      };
  const urls = new Set(current.articleLinks.map((a) => a.url));
  const incoming = links.filter(
    (a) => dateInZone(a.publishedAt) === day && !urls.has(a.url),
  );
  if (!incoming.length) return null;
  const articleLinks = combineLinks(current.articleLinks, incoming);
  return {
    ...current,
    articleLinks: classifyArticles(articleLinks, current.events, day),
    linksUpdated: capture,
    linkBase: current.linkRevision === revision ? current.linkBase : revision,
    linkRevision: revision + 1,
  };
}
export async function saveLinks(
  day,
  links,
  capture = new Date().toISOString(),
) {
  if (!links.length) return 0;
  const db = database();
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, error } = await db
      .from("daily_logs")
      .select("snapshot,revision")
      .eq("day", day)
      .maybeSingle();
    if (error) throw Error("Link store unavailable");
    const revision = data?.revision ?? 0;
    const snapshot = appendLinks(data?.snapshot, revision, day, links, capture);
    if (!snapshot) return 0;
    const table = db.from("daily_logs");
    const write = data
      ? table
          .update({ snapshot, revision: revision + 1 })
          .eq("day", day)
          .eq("revision", revision)
      : table.insert({ day, snapshot, revision: 1 });
    const result = await write.select("day").maybeSingle();
    if (result.data)
      return (
        snapshot.articleLinks.length -
        (data?.snapshot.articleLinks?.length ?? 0)
      );
    if (result.error && result.error.code !== "23505")
      throw Error("Link update failed");
  }
  throw Error("Archive changed while saving");
}
export async function refreshHeadlines(day) {
  const capture = new Date().toISOString();
  const { links, failed } = await collectHeadlines(day, capture);
  const added = await saveLinks(day, links, capture);
  return Response.json(
    { day, added, received: links.length, failed },
    { status: failed.length === 3 ? 503 : 200 },
  );
}
