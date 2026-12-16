import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileText,
  Tags,
  MapPin,
  Newspaper,
} from "lucide-react";
import { bn, clock, dayTitle, type Impact, type Log } from "@/lib/atlas";
import Statistics from "./statistics";
import { headlines, illustration, type Headline } from "@/lib/newsroom";
import { Story, locationOf } from "./archive";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";

type Props = {
  log: Log;
  impact: Impact | "all";
  topic: string;
  topics: string[];
  filter: (topic: string, impact: Impact | "all") => void;
  canFilterImpact: boolean;
  focusId: string;
  reset: () => void;
  showLinks: () => void;
  showAnalysis: () => void;
};

function Artwork({ item, lead = false }: { item: Headline; lead?: boolean }) {
  return (
    <img
      className="art"
      src={"/editorial/" + illustration(item) + ".webp"}
      alt="প্রতীকী চিত্র"
      title="প্রতীকী চিত্র"
      fetchPriority={lead ? "high" : "auto"}
      loading={lead ? "eager" : "lazy"}
    />
  );
}

function Metadata({ item }: { item: Headline }) {
  return (
    <span className="byline">
      {item.publisher && <span>{item.publisher}</span>}
      {item.time && (
        <span>
          <Clock3 />
          {clock(item.time)}
        </span>
      )}
    </span>
  );
}

function NewsLink({
  item,
  children,
  open,
  className,
}: {
  item: Headline;
  children: ReactNode;
  open: (item: Headline) => void;
  className?: string;
}) {
  return item.article ? (
    <a
      href={item.article.url}
      target="_blank"
      rel="noreferrer"
      className={className}
    >
      {children}
    </a>
  ) : (
    <button onClick={() => open(item)} className={className}>
      {children}
    </button>
  );
}

function Lead({
  items,
  open,
}: {
  items: Headline[];
  open: (item: Headline) => void;
}) {
  const [position, setPosition] = useState(0);
  const index = position % items.length;
  const item = items[index];
  const location = item.event && locationOf(item.event);
  return (
    <section className="lead" aria-label="প্রধান খবর">
      <NewsLink item={item} open={open} className="cover">
        <Artwork item={item} lead />

        <span className="lead-text" aria-live="polite">
          <span className="lead-meta">
            {item.topic !== "অন্যান্য" && <b>{item.topic}</b>}
            {location && (
              <span>
                <MapPin />
                {location}
              </span>
            )}
            {item.time && (
              <span>
                <Clock3 />
                {clock(item.time)}
              </span>
            )}
          </span>
          <span className="lead-title">{item.title}</span>
          {item.event?.summary && (
            <span className="lead-summary">{item.event.summary}</span>
          )}
        </span>
      </NewsLink>
      <div className="lead-actions">
        {items.length > 1 && (
          <div className="pages">
            {items.map((story, i) => (
              <button
                key={story.title}
                aria-label={"প্রধান খবর " + bn(i + 1)}
                aria-pressed={index === i}
                onClick={() => setPosition(i)}
              />
            ))}
          </div>
        )}

        {items.length > 1 && (
          <>
            <button
              aria-label="আগের খবর"
              onClick={() =>
                setPosition((index + items.length - 1) % items.length)
              }
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="পরের খবর"
              onClick={() => setPosition((index + 1) % items.length)}
            >
              <ChevronRight />
            </button>
          </>
        )}
      </div>
    </section>
  );
}

function Brief({
  log,
  items,
  limit,
  open,
}: {
  log: Log;
  items: Headline[];
  limit: number;
  open: (item: Headline) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const full = log.stage === "full";
  const updated =
    log.linksUpdated && log.linksUpdated > log.updated
      ? log.linksUpdated
      : log.updated;
  const title = full ? "দিনশেষের প্রতিবেদন" : "এখন পর্যন্ত সারাংশ";
  const totals = new Map<string, number>();
  for (const e of log.events) {
    if (e.topic && e.topic !== "অন্যান্য")
      totals.set(e.topic, (totals.get(e.topic) ?? 0) + 1);
  }
  const leadingTopics = [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([topic, count]) => topic + " (" + bn(count) + ")")
    .join(", ");
  const overview = (
    <>
      {log.articleLinks?.length
        ? bn(log.articleLinks.length) + "টি প্রকাশিত খবর ও "
        : ""}
      {bn(log.events.length)}টি বিশ্লেষিত ঘটনা।{" "}
      {leadingTopics && <>ঘটনার সংখ্যায় শীর্ষে {leadingTopics}।</>}
    </>
  );
  return (
    <section className="brief panel">
      <header>
        <h2>
          <FileText />
          {title}
        </h2>
        <span className="stage">
          <i />
          {full ? "পূর্ণ দিন" : "চলমান"}
        </span>
      </header>
      {full && <p>{overview}</p>}
      <ul>
        {items.slice(0, limit).map((item) => (
          <li key={item.title}>
            <NewsLink item={item} open={open}>
              {item.title}
            </NewsLink>
          </li>
        ))}
      </ul>
      <footer>
        <button className="red-link" onClick={() => setExpanded(true)}>
          পুরো প্রতিবেদন <ArrowRight />
        </button>
        <small>
          <Clock3 />
          {clock(updated)}
        </small>
      </footer>
      <Dialog open={expanded} onOpenChange={setExpanded}>
        <DialogContent
          className="reader-dialog report-dialog"
          aria-describedby={undefined}
        >
          <DialogTitle>{title}</DialogTitle>
          <small>
            {dayTitle(log.day)} · হালনাগাদ {clock(updated)}
          </small>
          <p>
            {overview}{" "}
            {!log.events.length && "এই নির্বাচনে শুধু প্রকাশিত শিরোনাম পাওয়া গেছে।"}
          </p>
          <ul>
            {items.map((item) => (
              <li key={item.title}>
                <NewsLink
                  item={item}
                  open={(story) => {
                    setExpanded(false);
                    open(story);
                  }}
                >
                  {item.title}
                </NewsLink>
                {item.event && <p>{item.event.summary || item.event.reason}</p>}
                <Metadata item={item} />
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </section>
  );
}

export default function FrontPage({
  log,
  impact,
  topic,
  topics,
  filter,
  canFilterImpact,
  focusId,
  reset,
  showLinks,
  showAnalysis,
}: Props) {
  const { leads, recent, selection } = useMemo(
    () => headlines(log, impact, topic),
    [log, impact, topic],
  );
  const [reading, setReading] = useState(() => focusId);
  const [expanded, setExpanded] = useState(false);
  const [limit, setLimit] = useState(8);
  const active = leads.find((s) => s.event?.id === reading)?.event;
  const open = (item: Headline) => setReading(item.event!.id);
  const main = leads.length ? leads : recent.slice(0, 5);
  const briefLimit = expanded ? 12 : 6;
  const briefItems = leads.concat(
    recent.slice(0, Math.max(0, briefLimit - leads.length)),
  );
  const more =
    leads.length > 1
      ? leads.slice(1)
      : recent.slice(leads.length ? 0 : 1, leads.length ? 3 : 4);
  const latest = recent.slice(leads.length > 1 ? 0 : leads.length ? 3 : 4);
  if (!main.length)
    return (
      <div className="empty">
        <Newspaper />
        <h2>এই নির্বাচনে কোনো খবর পাওয়া যায়নি।</h2>
        <button onClick={reset}>সব খবর দেখুন</button>
      </div>
    );
  return (
    <div className="front">
      <Statistics
        log={selection}
        topic={topic}
        impact={impact}
        filter={filter}
        canFilterImpact={canFilterImpact}
        showAnalysis={showAnalysis}
        showLinks={showLinks}
      />
      <div className="lead-panel panel">
        <header>
          <h2>প্রধান খবর</h2>
          <button onClick={showLinks} className="red-link">
            সব খবর <ArrowRight />
          </button>
        </header>
        <Lead items={main.slice(0, 5)} open={open} />
      </div>
      <aside>
        <Brief
          log={selection}
          items={briefItems}
          limit={briefLimit}
          open={open}
        />
        {topics.length > 1 && (
          <section className="panel topics">
            <header>
              <h2>
                <Tags />
                বিষয় ধরে পড়ুন
              </h2>
            </header>
            <div className="topic-options">
              {topics.map((t) => (
                <button
                  key={t}
                  aria-pressed={t === topic}
                  onClick={() => filter(topic === t ? "" : t, impact)}
                >
                  {t}
                </button>
              ))}
            </div>
          </section>
        )}
      </aside>
      {more.length > 0 && (
        <section className="front-feed panel">
          <header className="section-heading">
            <h2>{leads.length > 1 ? "গুরুত্বপূর্ণ খবর" : "আরও শিরোনাম"}</h2>
            {more.length > 3 && (
              <button
                className="red-link"
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? "কম দেখুন" : "সব দেখুন"} <ArrowRight />
              </button>
            )}
          </header>
          <div className="headlines">
            {more.slice(0, expanded ? more.length : 3).map((item) => (
              <NewsLink
                key={item.title}
                item={item}
                open={open}
                className="feature"
              >
                <Artwork item={item} />
                <span className="topic">{item.topic}</span>
                <strong>{item.title}</strong>
                <Metadata item={item} />
              </NewsLink>
            ))}
          </div>
        </section>
      )}
      {latest.length > 0 && (
        <section className="latest panel">
          <header className="section-heading">
            <h2>সর্বশেষ সংবাদ</h2>
            <button className="red-link" onClick={showLinks}>
              সব খবর <ArrowRight />
            </button>
          </header>
          {latest.slice(0, limit).map((item) => (
            <NewsLink
              key={item.title}
              item={item}
              open={open}
              className="latest-item"
            >
              <strong>{item.title}</strong>
              <Metadata item={item} />
            </NewsLink>
          ))}
          {latest.length > limit && (
            <button className="load-more" onClick={() => setLimit(limit + 10)}>
              আরও দেখুন
            </button>
          )}
        </section>
      )}
      {log.analysis && log.analysis !== "complete" && (
        <p className="notice">সংগৃহীত সব খবরের যাচাই এখনও শেষ হয়নি।</p>
      )}
      <Dialog open={!!active} onOpenChange={(v) => !v && setReading("")}>
        <DialogContent className="reader-dialog" aria-describedby={undefined}>
          <DialogTitle>খবরের বিস্তারিত</DialogTitle>
          {active && (
            <Story item={active} opened day={log.day} highlight={() => {}} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
