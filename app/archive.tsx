import { Label } from "./ui/label";
import { Input } from "./ui/input";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "./ui/collapsible";
import { Choice } from "./ui/choice";
import { Checkbox } from "./ui/checkbox";
import { ImpactBadge, ImpactFilter } from "./impact-filter";
import type { Impact } from "../lib/atlas";
import { Button } from "./ui/button";
import { useState } from "react";
import type { useMarketPrices } from "./use-market-prices";
import {
  bn,
  clock,
  dayTitle,
  dhakaDay,
  places,
  type Log,
  type NewsEvent,
} from "../lib/atlas";
import { idsOf } from "../lib/edition.js";
import countries from "../lib/countries.json";
import districts from "../scripts/district-index.json";
import products from "../lib/products.json";

const names: Record<string, string> = {
  ...countries,
  ...Object.fromEntries(districts.map((d) => [d.id, d.bn])),
};
const timestamp = (date: string) =>
  dayTitle(dhakaDay(new Date(date))) + " · " + clock(date);
// Publisher desks are only used to suggest links, never to infer an event location.
export function RecentReports({
  log,
  scope,
}: {
  log: Log;
  scope: "bd" | "world" | "all";
}) {
  const links = (log.articleLinks ?? [])
    .slice()
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
    .slice(0, 8);
  if (!links.length) return null;
  return (
    <section className="recent" aria-label="প্রকাশিত শিরোনাম">
      <h2>প্রকাশিত শিরোনাম</h2>
      <small>
        {scope === "all" ? "সকল উৎস" : "সংবাদমাধ্যমের বিভাগ অনুযায়ী"} · ঘটনার
        হিসাবের বাইরে
      </small>
      {links.map((a) => (
        <a href={a.url} target="_blank" rel="noreferrer" key={a.url}>
          <small>
            <ImpactBadge impact={a.impact} basis={a.impactBasis} />{" "}
            {a.publisher}
            {a.publishedAt ? " · " + clock(a.publishedAt) : ""}
          </small>
          {a.title} ↗
        </a>
      ))}
    </section>
  );
}
export function locationOf(e: NewsEvent) {
  return e.national
    ? "সারা দেশ"
    : e.global
      ? "বিশ্বজুড়ে"
      : idsOf(e)
          .map((id: string) => names[id] || id)
          .join(", ");
}
export function Story({
  item: e,
  day,
  opened,
  highlight,
}: {
  item: NewsEvent;
  day: string;
  opened: boolean;
  highlight: (ids: string[]) => void;
}) {
  const location = locationOf(e);
  return (
    <Collapsible
      onMouseEnter={() => highlight(idsOf(e))}
      onMouseLeave={() => highlight([])}
      onFocus={() => highlight(idsOf(e))}
      onBlur={() => highlight([])}
      className="story"
      id={"event-" + e.id}
      defaultOpen={opened}
    >
      <CollapsibleTrigger className="story-trigger">
        <span className="kicker">
          <ImpactBadge impact={e.impact} basis="event" /> {location}
          {e.topic && " · " + e.topic}
          {e.disputed && <strong>তথ্য যাচাই চলছে</strong>}
        </span>
        <span className="story-title">{e.title}</span>
        <span className="deck">{e.summary || e.reason}</span>
        <small>
          {bn(e.sources.length)}টি সূত্র {e.history?.length ? " · সংশোধিত" : ""}
          <span className="more">বিস্তারিত</span>
        </small>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="evidence">
          <p>
            ঘটনা · {dayTitle(e.day || day)}{" "}
            {e.countries?.length || e.global ? "(স্থানীয় তারিখ)" : ""}
            {e.occurredAt && " · বাংলাদেশে " + timestamp(e.occurredAt)}
          </p>
          {e.score != null && <p>প্রভাবের স্কোর · {bn(e.score)} / ১০০</p>}
          {e.summary && <p>প্রভাবের কারণ · {e.reason}</p>}
          {e.sources.map((s) => (
            <a key={s.url} href={s.url} target="_blank" rel="noreferrer">
              {s.publisher} ·{" "}
              {s.publishedAt ? timestamp(s.publishedAt) : "মূল প্রতিবেদন"} ↗
            </a>
          ))}
          {!!e.history?.length && (
            <section>
              <h3>পরিবর্তনের ইতিহাস</h3>
              {e.history.map((h, i) => (
                <article key={i}>
                  <b>{timestamp(h.when)}</b>
                  <p>{h.why}</p>
                  <p>
                    আগে · {h.previous.title} — {h.previous.summary}{" "}
                    {h.previous.reason}
                  </p>
                  <p>
                    এখন · {h.next.title} — {h.next.summary} {h.next.reason}
                  </p>
                  {h.sources.map((s) => (
                    <a
                      key={s.url}
                      href={s.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {s.publisher} ↗
                    </a>
                  ))}
                </article>
              ))}
            </section>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
const taka = new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 3 });
function range(min: number, max: number) {
  return "৳" + taka.format(min) + (min === max ? "" : "–" + taka.format(max));
}
export function Markets({
  log,
  market,
  setCity,
}: {
  log: Log;
  market: ReturnType<typeof useMarketPrices>;
  setCity: (id: string) => void;
}) {
  const news =
    log.articleLinks?.filter((a) =>
      /বাজারদর|বাজারে|দ্রব্যমূল্য|নিত্যপণ্য|দাম বে|দাম কম|খুচরা|মূল্যবৃদ্ধি/.test(a.title),
    ) ?? [];
  const { prices, city, failed, loading, retry } = market;
  const data = prices.filter((p) => p.city === city);
  const priceDay = data[0]?.day;
  const agency = data.find((p) => p.provider === "moa");
  const options: [string, string][] = places.map(([id, name]) => [id, name]);
  if (city === "portal" || prices.some((p) => p.city === "portal"))
    options.unshift(["portal", "পোর্টালের দর"]);
  const available = options.filter(
    ([id]) =>
      prices.some((p) => p.city === id) &&
      (id !== "portal" || city !== "portal"),
  );
  return (
    <section id="markets" className="archive-section">
      <header>
        <h2>বাজারদর</h2>
        <Choice
          label="বাজারদরের এলাকা"
          value={city}
          onChange={setCity}
          options={options}
        />
      </header>
      <div aria-live="polite">
        {priceDay ? (
          <>
            <p className="rate-date">
              <strong>{dayTitle(priceDay)}</strong> · বাংলাদেশের খুচরা মূল্য ·{" "}
              {bn(data.length)}/{bn(products.length)} পণ্যের দর
            </p>
            {priceDay !== log.day && (
              <p className="price-note">
                {dayTitle(log.day)} তারিখের দর পাওয়া যায়নি। সর্বশেষ প্রকাশিত দর
                দেখানো হচ্ছে ({dayTitle(priceDay)})।
              </p>
            )}
            {city === "portal" && (
              <p className="rate-origin">
                এ দর কোনো নির্দিষ্ট শহরের নয়। স্থানীয় খুচরা দর দেখতে শহর বাছুন।
              </p>
            )}
          </>
        ) : (
          <p className="price-note">
            {loading ? (
              "সর্বশেষ প্রকাশিত দর খোঁজা হচ্ছে…"
            ) : failed ? (
              <>
                আগের দর লোড করা যায়নি।{" "}
                <Button onClick={retry}>আবার চেষ্টা করুন</Button>
              </>
            ) : (
              <>
                {dayTitle(log.day)} ও আগের ৭ দিনে এই এলাকার খুচরা দর পাওয়া যায়নি।
              </>
            )}
          </p>
        )}
      </div>
      {!!available.length && (
        <div className="city-prices">
          <span>দর আছে</span>
          {available.map(([id, name]) => (
            <Button
              key={id}
              aria-pressed={city === id}
              onClick={() => setCity(id)}
            >
              {name}
            </Button>
          ))}
        </div>
      )}
      {agency && (
        <a
          className="market-source"
          href={agency.source}
          target="_blank"
          rel="noreferrer"
        >
          {agency.agency} · {agency.market} ↗
        </a>
      )}
      {!!data.length && (
        <ul className="price-list">
          {products.map((item) => {
            const p = data.find((p) => p.product === item.id);
            return (
              <li key={item.id}>
                <span>
                  {p?.alternative ? p.variety : item.name}{" "}
                  <small>/ {item.unit}</small>
                  {p?.variety && !p.alternative && (
                    <small className="variety">{p.variety}</small>
                  )}
                  {p?.alternative && (
                    <small className="variety">{item.name} এর বিকল্প</small>
                  )}
                </span>
                {p ? (
                  <div>
                    <strong>{range(p.min, p.max)}</strong>
                    {p.provider === "moa" ? (
                      p.product === "egg" &&
                      p.original && (
                        <small className="variety">
                          {p.originalUnit} · {range(...p.original)}
                        </small>
                      )
                    ) : (
                      <>
                        <br />
                        <a href={p.source} target="_blank" rel="noreferrer">
                          {p.market} ·{" "}
                          {p.official ? "কৃষি বিপণন অধিদপ্তর" : "সংবাদসূত্র"} ↗
                        </a>
                      </>
                    )}
                  </div>
                ) : (
                  <small>তথ্য পাওয়া যায়নি</small>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <h3>বাজারসংক্রান্ত সংবাদ · {dayTitle(log.day)}</h3>
      {news.length ? (
        news.map((a) => (
          <a
            className="market-news"
            key={a.url}
            href={a.url}
            target="_blank"
            rel="noreferrer"
          >
            <ImpactBadge impact={a.impact} basis={a.impactBasis} /> {a.title} ·{" "}
            {a.publisher} ↗
          </a>
        ))
      ) : (
        <p>সংশ্লিষ্ট সংবাদ পাওয়া যায়নি।</p>
      )}
    </section>
  );
}
export function Links({
  log,
  filtered,
  publisher,
  change,
}: {
  log: Log;
  filtered: boolean;
  publisher: string;
  change: (value: string) => void;
}) {
  const [query, setQuery] = useState(""),
    [impact, setImpact] = useState<Impact | "all">("all"),
    [free, setFree] = useState(false),
    [limit, setLimit] = useState(20);
  const all = log.articleLinks ?? [];
  const rows = [...all]
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
    .filter(
      (a) =>
        (impact === "all" || (a.impact ?? "unknown") === impact) &&
        (!publisher || publisher === a.publisher) &&
        (!free || !a.events?.length) &&
        a.title
          .normalize()
          .toLowerCase()
          .includes(query.normalize().trim().toLowerCase()),
    );
  return (
    <section className="archive-section" id="links">
      <header>
        <h2>সব খবর</h2>
        <b>
          {bn(rows.length)} / {bn(all.length)}
        </b>
      </header>
      <p>
        {dayTitle(log.day)} · প্রকাশের দিন অনুযায়ী, বাংলাদেশ সময়। ঘটনার সঙ্গে যুক্ত
        না হলে প্রভাবের মূল্যায়ন প্রাথমিক। পর্যাপ্ত তথ্য না থাকলে অনির্ধারিত।
      </p>
      {!filtered && (
        <ImpactFilter
          value={impact}
          onChange={(v) => {
            setImpact(v);
            setLimit(20);
          }}
        />
      )}
      <div className="refine">
        <Input
          type="search"
          aria-label="শিরোনাম খুঁজুন"
          placeholder="শিরোনাম খুঁজুন"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(20);
          }}
        />
        <Choice
          label="সংবাদমাধ্যম"
          value={publisher || "all"}
          onChange={(p) => {
            change(p === "all" ? "" : p);
            setLimit(20);
          }}
          options={[
            ["all", "সব সংবাদমাধ্যম"],
            ...[...new Set(all.map((a) => a.publisher))].map(
              (p) => [p, p] as const,
            ),
          ]}
        />
        <Label>
          <Checkbox
            checked={free}
            onCheckedChange={(v) => {
              setFree(v === true);
              setLimit(20);
            }}
          />
          ঘটনার সঙ্গে যুক্ত হয়নি
        </Label>
      </div>
      {!rows.length && <p>এই নির্বাচনে সংবাদ পাওয়া যায়নি।</p>}
      {rows.slice(0, limit).map((a) => (
        <article key={a.url} className="report-link">
          <small>
            <ImpactBadge impact={a.impact} basis={a.impactBasis} />{" "}
            {a.publisher} · {a.publishedAt ? clock(a.publishedAt) : "সময় অজানা"}{" "}
            ·{" "}
            {a.events?.length
              ? "ঘটনার সঙ্গে যুক্ত"
              : a.channel === "operator"
                ? "অপারেটরের সংযোজন"
                : a.channel === "feed"
                  ? "পোর্টাল ফিড"
                  : "অসংযুক্ত"}
          </small>
          <a target="_blank" rel="noreferrer" href={a.url}>
            {a.title} ↗
          </a>
          {a.events?.map((e) => (
            <a
              className="backlink"
              key={e.day + e.id}
              href={
                "?day=" +
                e.day +
                "&event=" +
                encodeURIComponent(e.id) +
                "#event-" +
                encodeURIComponent(e.id)
              }
            >
              {dayTitle(e.day)} · {e.title}
            </a>
          ))}
        </article>
      ))}
      {rows.length > limit && (
        <Button onClick={() => setLimit(limit + 20)}>আরও সংবাদ দেখুন ↓</Button>
      )}
    </section>
  );
}
