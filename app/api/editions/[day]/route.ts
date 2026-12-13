import { classifyArticles } from "../../../../lib/article-impact.js";
import { createClient } from "@supabase/supabase-js";
import { dhakaDay, type Log } from "../../../../lib/atlas";
import { assessment } from "../../../../lib/impact-score.js";

export const dynamic = "force-dynamic";

// Only the fields used by the public portal leave this server-side route.
const revision = ({
  title,
  reason,
  tier,
  summary,
}: {
  title: string;
  reason: string;
  tier?: string;
  summary?: string;
}) => ({ title, reason, tier, summary });
function publicEdition(s: Log): Log {
  const sourceReports = s.sourceReports?.map(
    ({ name, host, status, received, issues }) => ({
      name,
      host,
      status,
      received,
      issues: issues?.some((message) => message.includes("HTTP 403"))
        ? ["HTTP 403"]
        : [],
    }),
  );
  return {
    day: s.day,
    version: s.version,
    prices: s.prices?.map(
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
    ),
    stage: s.stage,
    cutoff: s.cutoff,
    updated: s.updated,
    linksUpdated: s.linksUpdated,
    analysis: s.analysis,
    events: s.events.map(
      ({
        id,
        title,
        reason,
        tier,
        district,
        point,
        national,
        sources,
        day,
        summary,
        topic,
        importance,
        districts,
        countries,
        global,
        occurredAt,
        timeZone,
        disputed,
        history,
      }) => ({
        day,
        summary,
        topic,
        importance,
        districts,
        countries,
        global,
        occurredAt,
        timeZone,
        disputed,
        history: history?.map(({ previous, next, when, why, sources }) => ({
          previous: revision(previous),
          next: revision(next),
          when,
          why,
          sources: sources.map(({ url, publisher }) => ({ url, publisher })),
        })),
        id,
        title,
        reason,
        tier,
        district,
        point,
        national,
        ...assessment(tier),
        sources: sources.map(({ url, publisher, publishedAt }) => ({
          url,
          publisher,
          publishedAt,
        })),
      }),
    ),
    weather: s.weather.map(({ id, name, lat, lon, min, max, rain }) => ({
      id,
      name,
      lat,
      lon,
      min,
      max,
      rain,
    })),
    articleLinks: classifyArticles(s.articleLinks ?? [], s.events, s.day).map(
      ({
        url,
        title,
        publisher,
        publishedAt,
        events,
        channel,
        impact,
        impactBasis,
      }: NonNullable<Log["articleLinks"]>[number]) => ({
        impact,
        impactBasis,
        channel,
        publishedAt,
        events: events?.map(
          ({ day, id, title }: { day: string; id: string; title: string }) => ({
            day,
            id,
            title,
          }),
        ),
        url,
        title,
        publisher,
      }),
    ),
    sourceReports,
    issues: s.issues?.length
      ? ["এই সংস্করণে কিছু তথ্য অসম্পূর্ণ। সংগ্রহের ফল খবরের উৎস অংশে দেখুন।"]
      : [],
  };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ day: string }> },
) {
  const { day } = await params;
  const time = Date.parse(day);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(time) ||
    new Date(time).toISOString().slice(0, 10) !== day ||
    day > dhakaDay()
  )
    return new Response(null, { status: 400 });

  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const { data, error } = await db
    .from("daily_logs")
    .select("snapshot")
    .eq("day", day)
    .maybeSingle();
  if (error) return new Response(null, { status: 503 });
  const snapshot: Log | undefined = data?.snapshot;
  if (
    !snapshot ||
    snapshot.day !== day ||
    !["partial", "full"].includes(snapshot.stage)
  )
    return new Response(null, { status: 404 });
  return Response.json(publicEdition(snapshot), {
    headers: {
      "Cache-Control": "public, max-age=0, s-maxage=15, must-revalidate",
    },
  });
}
