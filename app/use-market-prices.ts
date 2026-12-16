import { useEffect, useState } from "react";
import type { Log } from "@/lib/atlas";

type Prices = NonNullable<Log["prices"]>;
type History = { day: string; prices: Prices; failed?: boolean };

export function useMarketPrices(
  log: Log | null,
  enabled: boolean,
  chosen: string,
) {
  const [history, setHistory] = useState<History>();
  const day = log?.day;
  const current = log?.prices?.filter((p) => p.day === day) ?? [];
  const saved = history?.day === day ? history : undefined;
  const needsHistory =
    enabled &&
    day &&
    !saved &&
    !current.some((p) => !chosen || p.city === chosen);

  useEffect(() => {
    if (!needsHistory || !day) return;
    const controller = new AbortController();
    async function load(date: string) {
      try {
        const response = await fetch("/api/markets/" + date, {
          signal: controller.signal,
          credentials: "omit",
        });
        if (!response.ok) throw Error();
        const prices: Prices = await response.json();
        if (!controller.signal.aborted) setHistory({ day: date, prices });
      } catch {
        if (!controller.signal.aborted)
          setHistory({ day: date, prices: [], failed: true });
      }
    }
    void load(day);
    return () => controller.abort();
  }, [day, needsHistory]);

  const cities = new Set(current.map((p) => p.city));
  const prices = [
    ...current,
    ...(saved?.prices ?? []).filter((p) => !cities.has(p.city)),
  ];
  // Current reports come first. History is sorted newest to oldest by the API.
  const latest = prices[0]?.day;
  const portal = prices.some((p) => p.city === "portal" && p.day === latest);
  const city = chosen || (portal ? "portal" : (prices[0]?.city ?? "dhaka"));
  return {
    city,
    prices,
    loading: !!needsHistory,
    failed: !!saved?.failed,
    retry: () => setHistory(undefined),
  };
}
