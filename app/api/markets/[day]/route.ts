import { archiveForDay, publicPrices } from "../../archive";
import type { Log } from "@/lib/atlas";

export const dynamic = "force-dynamic";

type MarketEdition = Pick<Log, "day" | "prices" | "stage"> & {
  edition: string;
};

// Keep the latest available report for each location.
// A missing product must never be filled with a price from a different day.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ day: string }> },
) {
  const { day } = await params;
  const db = archiveForDay(day);
  if (!db) return new Response(null, { status: 400 });
  const since = new Date(Date.parse(day) - 7 * 86400000)
    .toISOString()
    .slice(0, 10);
  const { data, error } = await db
    .from("daily_logs")
    .select(
      "day, prices:snapshot->prices, stage:snapshot->>stage, edition:snapshot->>day",
    )
    .gte("day", since)
    .lt("day", day)
    .order("day", { ascending: false })
    .overrideTypes<MarketEdition[], { merge: false }>();
  if (error) return new Response(null, { status: 503 });

  const latest = new Map<string, string>();
  const quotes: NonNullable<Log["prices"]> = [];
  for (const row of data) {
    if (
      row.day !== row.edition ||
      !["partial", "full"].includes(row.stage) ||
      !Array.isArray(row.prices)
    )
      continue;
    for (const price of row.prices) {
      if (
        price?.day !== row.day ||
        !price.city ||
        !Number.isFinite(price.min) ||
        !Number.isFinite(price.max) ||
        price.min <= 0 ||
        price.max < price.min
      )
        continue;
      if (!latest.has(price.city)) latest.set(price.city, row.day);
      if (latest.get(price.city) === row.day) quotes.push(price);
    }
  }
  return Response.json(publicPrices(quotes), {
    headers: { "Cache-Control": "public, max-age=60, s-maxage=300" },
  });
}
