import { useMemo, useState, useId } from "react";
import {
  Activity,
  ArrowUpRight,
  ChartPie,
  Clock3,
  Layers3,
  Newspaper,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { bn, clock, dhakaDay, type Log, type Impact } from "@/lib/atlas";
import { articleTopic } from "@/lib/newsroom";

type Props = {
  log: Log;
  impact: Impact | "all";
  topic: string;
  filter: (topic: string, impact: Impact | "all") => void;
  canFilterImpact: boolean;
  showLinks: () => void;
  showAnalysis: () => void;
};
const hourOf = (instant: string) =>
  new Date(Date.parse(instant) + 6 * 3600000).getUTCHours();
function aggregate(log: Log) {
  const articles = !!log.articleLinks?.length;
  const data = articles
    ? log.articleLinks!.map((a) => ({
        at: a.publishedAt,
        topic: articleTopic(a),
        impact: a.impact ?? "unknown",
        publisher: a.publisher,
      }))
    : log.events.map((e) => ({
        at: e.sources[0]?.publishedAt ?? e.occurredAt,
        topic: e.topic || "অন্যান্য",
        impact: e.impact,
        publisher: e.sources[0]?.publisher,
      }));
  const hours = Array.from({ length: 24 }, () => ({
    total: 0,
    positive: 0,
    negative: 0,
    sources: new Set<string>(),
  }));
  const sources = new Set<string>();
  const topics = new Map<string, number>();
  let total = 0,
    positive = 0,
    negative = 0,
    missing = 0;
  const updated =
    log.linksUpdated && log.linksUpdated > log.updated
      ? log.linksUpdated
      : log.updated;
  let last =
    log.stage === "full" || dhakaDay(new Date(updated)) > log.day
      ? 23
      : hourOf(updated);
  for (const row of data) {
    total++;
    topics.set(row.topic, (topics.get(row.topic) ?? 0) + 1);
    if (row.publisher) sources.add(row.publisher);
    if (row.impact === "positive") positive++;
    if (row.impact === "negative") negative++;
    if (
      !row.at ||
      !Number.isFinite(Date.parse(row.at)) ||
      new Date(Date.parse(row.at) + 6 * 3600000).toISOString().slice(0, 10) !==
        log.day
    ) {
      missing++;
      continue;
    }
    const hour = hourOf(row.at);
    last = Math.max(last, hour);
    hours[hour].total++;
    if (row.publisher) hours[hour].sources.add(row.publisher);
    if (row.impact === "positive" || row.impact === "negative")
      hours[hour][row.impact]++;
  }
  const series = hours.slice(0, last + 1);
  return {
    total,
    positive,
    negative,
    sources: sources.size,
    missing,
    articles,
    updated,
    series,
    topics: [...topics.entries()].sort((a, b) => b[1] - a[1]),
  };
}
type Stats = ReturnType<typeof aggregate>;
const percentage = (n: number, total: number) =>
  bn(total ? (100 * n) / total : 0) + "%";
const hourLabel = (n: number) => (n < 10 ? "০" : "") + bn(n) + ":০০";
function curve(data: number[], max: number) {
  const coords = data.map((value, index) => [
    (100 * index) / Math.max(data.length - 1, 1),
    100 - (value / max) * 100,
  ]);
  return coords
    .map(([x, y], i) => {
      if (!i) return "M0 " + y;
      const [prevX, prevY] = coords[i - 1];
      const d = (x - prevX) * 0.36;
      return (
        "C" +
        (prevX + d) +
        " " +
        prevY +
        " " +
        (x - d) +
        " " +
        y +
        " " +
        x +
        " " +
        y
      );
    })
    .join(" ");
}
function Line({
  values,
  max,
  mini = false,
}: {
  values: number[];
  max: number;
  mini?: boolean;
}) {
  const id = useId();
  const path = curve(values, max);
  return (
    <svg
      className={mini ? "spark" : "area"}
      aria-hidden="true"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity=".28" />
          <stop offset="100%" stopColor="currentColor" stopOpacity=".015" />
        </linearGradient>
      </defs>
      <path d={path + " L100 100 L0 100 Z"} fill={"url(#" + id + ")"} />
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth={mini ? 1.8 : 2.6}
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
      />
    </svg>
  );
}
function Trend({ stats }: { stats: Stats }) {
  const [cumulative, setCumulative] = useState(false);
  const [index, setIndex] = useState<number | null>(null);
  let sum = 0;
  const values = stats.series.map((h) =>
    cumulative ? (sum += h.total) : h.total,
  );
  const top = Math.max(...values);
  const interval =
    [
      1, 2, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 250, 300, 400,
      500, 1000,
    ].find((n) => n * 4 >= top) ?? Math.ceil(top / 4);
  const max = interval * 4;
  const last = values.length - 1;
  const step = Math.max(1, Math.ceil(last / 7));
  const active = Math.min(index ?? values.indexOf(top), last);
  const x = (active / Math.max(last, 1)) * 100;
  return (
    <section className="panel timeline">
      <header>
        <h2>
          <Activity />
          {stats.articles ? "খবর প্রকাশের ধারা" : "ঘটনার সময়রেখা"}
        </h2>
        <div className="chart-switch">
          {["ঘণ্টাভিত্তিক", "ক্রমপুঞ্জিত"].map((name, i) => (
            <button
              key={name}
              aria-pressed={cumulative === !!i}
              onClick={() => setCumulative(!!i)}
            >
              {name}
            </button>
          ))}
        </div>
      </header>
      {top ? (
        <div
          className="plot"
          role="slider"
          tabIndex={0}
          aria-label="সময় অনুযায়ী সংখ্যা"
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={active}
          aria-valuetext={hourLabel(active) + " · " + bn(values[active])}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              setIndex(
                Math.max(
                  0,
                  Math.min(last, active + (e.key === "ArrowRight" ? 1 : -1)),
                ),
              );
            }
          }}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setIndex(
              Math.max(
                0,
                Math.min(
                  last,
                  Math.round(((e.clientX - rect.left) * last) / rect.width),
                ),
              ),
            );
          }}
          onPointerLeave={() => setIndex(null)}
          onBlur={() => setIndex(null)}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="grid-line" style={{ bottom: i * 25 + "%" }}>
              <span>{bn(i * interval)}</span>
            </div>
          ))}
          {values.map((_, i) =>
            i % step === 0 || (i === last && last % step >= step * 0.6) ? (
              <span
                key={i}
                className="hour"
                style={{ left: (i / Math.max(last, 1)) * 100 + "%" }}
              >
                {hourLabel(i)}
              </span>
            ) : null,
          )}
          {last > 0 && <Line values={values} max={max} />}
          <div className="pointer" style={{ left: x + "%" }}>
            <i style={{ bottom: (values[active] / max) * 100 + "%" }}>
              <b
                style={{
                  transform:
                    x < 14
                      ? "translateX(1%)"
                      : x > 86
                        ? "translateX(-100%)"
                        : "translateX(-50%)",
                }}
              >
                {hourLabel(active)} · {bn(values[active])}টি
              </b>
            </i>
          </div>
        </div>
      ) : (
        <p className="no-times">এই নির্বাচনে সময়সহ কোনো রেকর্ড নেই।</p>
      )}
      <small>
        বাংলাদেশ সময়
        {stats.missing > 0
          ? " · " + bn(stats.missing) + "টির এই দিনের সময় পাওয়া যায়নি"
          : ""}
      </small>
    </section>
  );
}
const hues = [
  "var(--rose)",
  "#12b6a0",
  "#f2ab43",
  "#9073df",
  "#f07578",
  "var(--other)",
];
function Distribution({
  stats,
  filter,
  impact,
  topic,
}: Pick<Props, "filter" | "impact" | "topic"> & { stats: Stats }) {
  const [hover, setHover] = useState(-1);
  const [all, setAll] = useState(false);
  const groups = stats.topics.slice(0, stats.topics.length > 6 ? 5 : 6);
  const rest = stats.topics.slice(groups.length);
  if (rest.length)
    groups.push(["বাকি বিষয়", rest.reduce((n, t) => n + t[1], 0)]);
  let offset = 0;
  return (
    <section className="panel distribution">
      <header>
        <h2>
          <ChartPie />
          বিষয়ভিত্তিক বণ্টন
        </h2>
        {rest.length > 0 && (
          <button className="red-link" onClick={() => setAll(!all)}>
            {all ? "কম দেখুন" : "সব বিষয়"}
            <ArrowUpRight />
          </button>
        )}
      </header>
      <div className="breakdown">
        <div className="topic-ring">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            {groups.map(([name, n], i) => {
              const portion = (n / stats.total) * 100;
              const start = offset;
              offset += portion;
              const arc =
                groups.length === 1
                  ? 100
                  : portion - Math.min(0.55, portion * 0.15);
              return (
                <circle
                  key={name}
                  cx="60"
                  cy="60"
                  r="49"
                  stroke={hues[i]}
                  strokeWidth={hover === i ? 21 : 17}
                  pathLength={100}
                  strokeDasharray={arc + " " + (100 - arc)}
                  strokeDashoffset={-start}
                  fill="none"
                  onPointerEnter={() => setHover(i)}
                  onPointerLeave={() => setHover(-1)}
                />
              );
            })}
          </svg>
          <div>
            <strong>{bn(groups[hover]?.[1] ?? stats.total)}</strong>
            <small>
              {groups[hover]?.[0] ?? (stats.articles ? "মোট খবর" : "মোট ঘটনা")}
            </small>
          </div>
        </div>
        <div className="topic-key">
          {groups.map(([name, n], i) => (
            <button
              key={name}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(-1)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(-1)}
              onClick={() =>
                rest.length && i === 5
                  ? setAll(!all)
                  : filter(topic === name ? "" : name, impact)
              }
            >
              <i style={{ background: hues[i] }} />
              {name}
              <b>{bn(n)}</b>
              <span>{percentage(n, stats.total)}</span>
            </button>
          ))}
        </div>
      </div>
      {all && (
        <div className="extra-topics">
          {rest.map(([name, count]) => (
            <button key={name} onClick={() => filter(name, impact)}>
              {name} · {bn(count)}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
export default function Statistics(props: Props) {
  const {
    log,
    topic,
    impact,
    showLinks,
    showAnalysis,
    canFilterImpact,
    filter,
  } = props;
  const stats = useMemo(() => aggregate(log), [log]);
  const metrics = [
    [
      "total",
      stats.articles ? "মোট খবর" : "মোট ঘটনা",
      Newspaper,
      () =>
        topic || impact !== "all"
          ? filter("", "all")
          : stats.articles
            ? showLinks()
            : showAnalysis(),
    ],
    [
      "positive",
      "ইতিবাচক",
      TrendingUp,
      () => filter(topic, impact === "positive" ? "all" : "positive"),
    ],
    [
      "negative",
      "নেতিবাচক",
      TrendingDown,
      () => filter(topic, impact === "negative" ? "all" : "negative"),
    ],
    ["sources", "সংবাদমাধ্যম", Layers3, showAnalysis],
  ] as const;
  return (
    <div className="snapshot">
      <div className="stats-heading">
        <h1>
          {log.day === dhakaDay() ? "আজকের পরিসংখ্যান" : "দিনের পরিসংখ্যান"}
        </h1>
        <span>
          <i />
          {log.stage === "full" ? "পূর্ণ দিন" : "চলমান"}
        </span>
        <small>
          <Clock3 />
          হালনাগাদ {clock(stats.updated)}
        </small>
        <button className="red-link" onClick={showAnalysis}>
          প্রভাব ও সূত্র <ArrowUpRight />
        </button>
      </div>
      <div className="metrics">
        {metrics.map(([key, title, Icon, click]) => {
          const values = stats.series.map((row) =>
            key === "sources" ? row.sources.size : row[key],
          );
          const high = Math.max(...values);
          const polarity = key === "positive" || key === "negative";
          return (
            <button
              key={key}
              data-metric={key}
              disabled={polarity && (!canFilterImpact || !stats[key])}
              onClick={click}
            >
              <span>
                <i>
                  <Icon />
                </i>
                {title}
              </span>
              <strong>{bn(stats[key])}</strong>
              <small>
                {polarity
                  ? "মোটের " + percentage(stats[key], stats.total)
                  : key === "total"
                    ? bn(log.events.length) + "টি বিশ্লেষিত ঘটনা"
                    : "উৎস বিশ্লেষণ ↗"}
              </small>
              {high > 0 && values.length > 1 && (
                <Line values={values} max={high} mini />
              )}
            </button>
          );
        })}
      </div>
      <div className="plots">
        <Trend stats={stats} />
        <Distribution stats={stats} {...props} />
      </div>
    </div>
  );
}
