import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { migrate, normalize } from "../lib/edition.js";
const [file, flag] = process.argv.slice(2);
if (!file || !["--apply", "--rehearse"].includes(flag))
  throw Error("Specify backup JSON and --rehearse or --apply");
const backup = JSON.parse(await readFile(file, "utf8"));
assert.equal(backup.version, 1);
const rows = backup.rows;
const applying = flag === "--apply";
let db;
if (applying) {
  db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } },
  );
} else {
  const { PGlite } = await import("@electric-sql/pglite");
  db = await PGlite.create();
  await db.exec(
    "create table daily_logs(day date primary key,snapshot jsonb not null, revision bigint not null)",
  );
  for (const r of rows)
    await db.query("insert into daily_logs values($1,$2,$3)", [
      r.day,
      JSON.stringify(r.snapshot),
      r.revision,
    ]);
  await db.exec(
    await readFile(
      new URL("../supabase/edition-v2.sql", import.meta.url),
      "utf8",
    ),
  );
}
const load = async (day) => {
  if (!applying)
    return (
      await db.query(
        "select snapshot,revision::int from daily_logs where day=$1",
        [day],
      )
    ).rows[0];
  const { data, error } = await db
    .from("daily_logs")
    .select("snapshot,revision")
    .eq("day", day)
    .single();
  if (error) throw Error(error.code);
  return data;
};
let writes = 0,
  events = 0,
  links = 0,
  retained = 0;
try {
  for (const r of rows) {
    assert.equal(r.day, r.snapshot.day);
    const next = migrate(r.snapshot);
    assert.deepEqual(migrate(next), next);
    assert.deepEqual(normalize(next), next);
    assert.deepEqual(next.original ?? next, r.snapshot.original ?? r.snapshot);
    const urls = new Set(next.articleLinks.map((a) => a.url));
    for (const a of r.snapshot.articleLinks ?? []) assert(urls.has(a.url));
    for (const [i, e] of r.snapshot.events.entries()) {
      assert.equal(next.events[i].id, e.id);
      assert.deepEqual(next.events[i].sources, e.sources);
      assert.equal(next.events[i].district, e.district);
    }
    events += next.events.length;
    links += urls.size;
    const old = await load(r.day);
    if (old.snapshot.version === 2) {
      retained++;
      continue;
    }
    assert.deepEqual(
      old.snapshot,
      r.snapshot,
      "day changed since backup: " + r.day,
    );
    assert.equal(old.revision, r.revision);
    if (applying) {
      const { error, data } = await db
        .from("daily_logs")
        .update({ snapshot: next, revision: r.revision + 1 })
        .eq("day", r.day)
        .eq("revision", r.revision)
        .select("day")
        .single();
      if (error || !data) throw Error("Revision changed: " + r.day);
    } else
      await db.query(
        "update daily_logs set snapshot=$1,revision=revision+1 where day=$2",
        [JSON.stringify(next), r.day],
      );
    const actual = await load(r.day);
    assert.deepEqual(actual.snapshot, next);
    writes++;
  }
  if (!applying) {
    const n = await db.query(
      "select (select count(*)::int from archive_v2.events) as events, (select count(*)::int from archive_v2.articles) as links",
    );
    assert.deepEqual(n.rows[0], { events, links });
    const secured = await db.query(
      "select count(*)::int as n from pg_tables where schemaname='archive_v2' and rowsecurity",
    );
    assert.equal(secured.rows[0].n, 6);
  }
  console.log({
    mode: flag,
    days: rows.length,
    writes,
    retained,
    events,
    links,
  });
} finally {
  if (!applying) await db.close();
}
