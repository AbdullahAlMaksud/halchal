import "server-only";
import { createClient } from "@supabase/supabase-js";
import { dhakaDay, type Log } from "@/lib/atlas";

export function archiveForDay(day: string) {
  const time = Date.parse(day);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(time) ||
    new Date(time).toISOString().slice(0, 10) !== day ||
    day > dhakaDay()
  )
    return null;

  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
}

export function publicPrices(prices: Log["prices"]) {
  return prices?.map(
    ({
      city,
      day,
      market,
      product,
      unit,
      min,
      max,
      source,
      official,
      provider,
      agency,
      variety,
      alternative,
      original,
      originalUnit,
    }) => ({
      provider,
      agency,
      variety,
      alternative,
      original,
      originalUnit,
      city,
      day,
      market,
      product,
      unit,
      min,
      max,
      source,
      official,
    }),
  );
}
