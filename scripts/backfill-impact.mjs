// Apply only the classification fields. A changed revision requires a new backup.
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { classifyArticles, eventImpact } from "../lib/article-impact.js";
const [file, mode] = process.argv.slice(2);
if (!file || !["--check", "--apply"].includes(mode))
  throw Error("Pass a backup file and --check or --apply");
const { version, rows } = JSON.parse(await readFile(file, "utf8"));
assert.equal(version, 1);
const db =
  mode === "--apply"
    ? createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY,
        { auth: { persistSession: false } },
      )
    : null;
const impacts = new Map();
for (const { day, snapshot } of rows) {
  assert.equal(day, snapshot.day);
  for (const e of snapshot.events)
    impacts.set(day + "|" + e.id, eventImpact(e));
}
const totals = { positive: 0, negative: 0, mixed: 0, unknown: 0 };
let changed = 0;
for (const { day, snapshot, revision } of rows) {
  const old = snapshot.articleLinks || [];
  const next = classifyArticles(
    old.map((a) => ({
      ...a,
      events: (a.events || []).map((ref) => {
        const impact = impacts.get(ref.day + "|" + ref.id);
        return impact && ref.day !== day ? { ...ref, impact } : ref;
      }),
    })),
    snapshot.events,
    day,
  );
  assert.deepEqual(
    next.map((a) => a.url),
    old.map((a) => a.url),
  );
  for (const a of next) {
    assert(Object.hasOwn(totals, a.impact));
    totals[a.impact]++;
  }
  if (
    JSON.stringify(old) === JSON.stringify(next) ||
    old.every(
      (a, i) =>
        a.impact === next[i].impact &&
        a.impactBasis === next[i].impactBasis &&
        JSON.stringify(a.events) === JSON.stringify(next[i].events),
    )
  )
    continue;
  if (db) {
    const { data: prior, error } = await db
      .from("daily_logs")
      .select("snapshot,revision")
      .eq("day", day)
      .single();
    if (error || prior.revision !== revision)
      throw Error("Refresh backup for " + day);
    assert.deepEqual(prior.snapshot, snapshot, "Backup mismatch for " + day);
    const updated = { ...snapshot, articleLinks: next };
    const { data, error: err } = await db
      .from("daily_logs")
      .update({ snapshot: updated, revision: revision + 1 })
      .eq("day", day)
      .eq("revision", revision)
      .select("snapshot")
      .single();
    if (err) throw Error("Unable to update " + day);
    assert.deepEqual(data.snapshot, updated, "Storage mismatch for " + day);
  }
  changed++;
}
console.log({ days: rows.length, changed, totals, mode });
