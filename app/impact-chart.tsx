import { useState } from "react";
import {
  PieChart,
  Pie,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts";
import { ChartContainer, ChartTooltip } from "./ui/chart";
import { ToggleGroup, ToggleGroupItem } from "./ui/toggle-group";
import ChartFrame from "./chart-frame";
import {
  bn,
  colors,
  label,
  type Impact,
  type NewsEvent,
  type Log,
} from "../lib/atlas";
import { impactRubric } from "../lib/impact-score.js";
const impacts = Object.keys(label) as Impact[];
const config = Object.fromEntries(
  impacts.map((k) => [k, { color: colors[k], label: label[k] }]),
);
const rubricScores = Object.values(impactRubric).flatMap((row) =>
  row.score === null ? [] : [row.score],
);
export default function ImpactChart({
  events,
  links,
  day,
}: {
  events: NewsEvent[];
  links: NonNullable<Log["articleLinks"]>;
  day: string;
}) {
  const [view, setView] = useState(
    links.length || !events.length ? "links" : "events",
  );
  const articles = view === "links";
  const data = articles ? links : events;
  const totals = impacts.map((k) => ({
    key: k,
    name: label[k],
    count: data.filter((a) => (a.impact ?? "unknown") === k).length,
    fill: colors[k],
  }));
  const scores = events.flatMap((e) => (e.score == null ? [] : [e.score]));
  const average = scores.length
    ? bn(scores.reduce((a, b) => a + b, 0) / scores.length)
    : null;
  const bins = [...new Set([...rubricScores, ...scores])]
    .sort((a, b) => a - b)
    .map((score) => ({
      score,
      count: scores.filter((s) => s === score).length,
    }));
  return (
    <ChartFrame title="সারা দিনের সংবাদচিত্র" day={day} className="impact-chart">
      <ToggleGroup
        type="single"
        aria-label="চার্টের তথ্য"
        value={view}
        onValueChange={(v) => v && setView(v)}
        className="chart-modes"
      >
        <ToggleGroupItem value="links">সব খবর</ToggleGroupItem>
        <ToggleGroupItem value="events" aria-label="ঘটনার পাই চার্ট দেখুন">
          ঘটনা
        </ToggleGroupItem>
        <ToggleGroupItem value="scores" aria-label="স্কোরের লাইন চার্ট দেখুন">
          লাইন চার্ট
        </ToggleGroupItem>
      </ToggleGroup>
      <p>
        {articles
          ? bn(links.length) + "টি সংবাদ লিংক"
          : bn(events.length) +
            "টি যাচাইকৃত ঘটনা" +
            (average
              ? " · গড় " + average + "/১০০ (" + bn(scores.length) + "টি ঘটনা)"
              : "")}
      </p>
      {view === "scores" ? (
        scores.length ? (
          <figure className="impact-line">
            <figcaption>স্কোর অনুযায়ী ঘটনার সংখ্যা</figcaption>
            <ChartContainer
              config={{ count: { label: "ঘটনা", color: "#272622" } }}
              aria-label={bins
                .map((b) => bn(b.score) + " স্কোরে " + bn(b.count) + "টি ঘটনা")
                .join(", ")}
            >
              <LineChart
                data={bins}
                margin={{ top: 12, right: 18, left: 0, bottom: 2 }}
              >
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="score"
                  tickFormatter={bn}
                  interval={0}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  width={32}
                  tickFormatter={bn}
                  axisLine={false}
                  tickLine={false}
                />
                <ChartTooltip
                  formatter={(v) => [bn(Number(v)), "ঘটনা"]}
                  labelFormatter={(s) => "স্কোর " + bn(Number(s))}
                />
                <Line
                  isAnimationActive={false}
                  dataKey="count"
                  stroke="#292824"
                  strokeWidth={2}
                  dot={{ r: 4, fill: "#b5231d", stroke: "white" }}
                />
              </LineChart>
            </ChartContainer>
          </figure>
        ) : (
          <p>সংখ্যাগত স্কোর পাওয়া যায়নি।</p>
        )
      ) : data.length ? (
        <div className="impact-pie-view">
          <ChartContainer config={config} className="impact-pie">
            <PieChart>
              <ChartTooltip formatter={(v, n) => [bn(Number(v)), n]} />
              <Pie
                isAnimationActive={false}
                data={totals.filter((t) => t.count)}
                dataKey="count"
                nameKey="name"
                innerRadius="54%"
                outerRadius="94%"
                stroke="#fff"
                strokeWidth={1}
                startAngle={90}
                endAngle={-270}
              />
            </PieChart>
          </ChartContainer>
          <ul>
            {totals.map(({ key, name, count, fill }) => (
              <li key={key}>
                <i style={{ backgroundColor: fill }} />
                {name}
                <strong>{bn((100 * count) / data.length)}%</strong>
                <span>({bn(count)})</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p>
          {articles
            ? "এ দিনের সংবাদ লিংক পাওয়া যায়নি।"
            : "এ অঞ্চলে কোনো ঘটনা নিশ্চিত হয়নি।"}
        </p>
      )}
    </ChartFrame>
  );
}
