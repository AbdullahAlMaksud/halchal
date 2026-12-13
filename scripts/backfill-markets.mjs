// Backfill only existing dates. Identical results are a no-op.
// Run with the path of a fresh, private backup outside the repository.
import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { loadDirectory, ministryPrices } from "./moa.mjs";
import { mergePrices } from "./markets.mjs";
const [file, mode] = process.argv.slice(2);
if (!file || !["--check", "--apply"].includes(mode))
  throw Error("Expected a private backup and --check or --apply");
const { version, rows } = JSON.parse(await readFile(file, "utf8"));
if (
  version !== 1 ||
  !Array.isArray(rows) ||
  rows.some(
    (r) =>
      !r.snapshot ||
      r.day !== r.snapshot.day ||
      !/^\d{4}-\d\d-\d\d$/.test(r.day),
  )
)
  throw Error("Invalid archive backup");
const db =
  mode === "--apply"
    ? createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY,
        { auth: { persistSession: false } },
      )
    : null;
const directory = await loadDirectory();
let saved = 0,
  skipped = 0;
for (const { day, snapshot, revision } of [...rows].reverse()) {
  const found = await ministryPrices(day, directory);
  const prices = mergePrices(snapshot.prices ?? [], found);
  console.log(
    day,
    found.length,
    [...new Set(found.map((p) => p.city))].join(","),
  );
  if (!found.length || isDeepStrictEqual(snapshot.prices, prices)) continue;
  if (!db) continue;
  const { data: prior, error } = await db
    .from("daily_logs")
    .select("snapshot,revision")
    .eq("day", day)
    .single();
  if (
    error ||
    prior.revision !== revision ||
    !isDeepStrictEqual(prior.snapshot, snapshot)
  ) {
    console.warn("Refresh backup for changed date", day);
    skipped++;
    continue;
  }
  const next = { ...snapshot, prices };
  const res = await db
    .from("daily_logs")
    .update({ snapshot: next, revision: revision + 1 })
    .eq("day", day)
    .eq("revision", revision)
    .select("snapshot")
    .single();
  if (res.error || !isDeepStrictEqual(res.data?.snapshot, next))
    throw Error("Price write not confirmed for " + day);
  saved++;
}
console.log({ mode, saved, skipped });
if (skipped) process.exitCode = 1;
