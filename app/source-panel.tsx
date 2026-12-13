import { Button } from "./ui/button";
import publishers from "../lib/publishers.json";
import pilot from "../lib/pilot-source-check.json";
import { bn, clock, dayTitle, type Log } from "../lib/atlas";

export default function SourcePanel({
  log,
  day,
  demo,
  select,
}: {
  log: Log | null;
  day: string;
  demo: boolean;
  select: (name: string) => void;
}) {
  const usePilot = demo && day === pilot.day;
  const reports = usePilot ? pilot.reports : log?.sourceReports;
  const checkedAt = usePilot ? pilot.checkedAt : reports && log?.updated;
  return (
    <section
      className="source-panel"
      id="sources"
      aria-labelledby="source-heading"
    >
      <div className="source-header">
        <h2 id="source-heading">খবরের উৎস</h2>
        {checkedAt && (
          <span>
            {usePilot ? "পাইলটের প্রকৃত উৎস পরীক্ষা" : "মূল সংগ্রহ"} ·{" "}
            {dayTitle(day)} · {clock(checkedAt)}
            {!usePilot && log?.linksUpdated && (
              <> · লিংক হালনাগাদ {clock(log.linksUpdated)}</>
            )}
          </span>
        )}
      </div>
      <ul className="publishers">
        {publishers.map((p) => {
          const report = reports?.find((r) => r.host === p.host);
          const linked = new Map<string, string>();
          if (!demo)
            for (const event of log?.events ?? [])
              for (const source of event.sources)
                if (source.publisher === p.name)
                  linked.set(source.url, event.title);
          const originals =
            log?.articleLinks?.filter((a) => a.publisher === p.name) ?? [];
          const feeds = originals.filter((a) => a.channel === "feed").length;
          const manual = originals.filter(
            (a) => a.channel === "operator",
          ).length;
          const status = !report
            ? linked.size || originals.length
              ? "আর্কাইভে ব্যবহৃত"
              : "নির্ধারিত উৎস"
            : report.status === "error"
              ? "সংগ্রহ ব্যর্থ"
              : report.status === "partial"
                ? "আংশিক সংগ্রহ"
                : report.status === "empty"
                  ? "এই সময়ে প্রতিবেদন মেলেনি"
                  : "সংগ্রহ সফল";
          return (
            <li key={p.host}>
              <a
                className="publisher-name"
                href={"https://" + p.host + (p.home || "")}
                target="_blank"
                rel="noreferrer"
              >
                {p.name}
                <span aria-hidden="true">↗</span>
              </a>
              <div className="source-meta">
                <strong>{status}</strong>
                {report && <span> · {bn(report.received)} প্রতিবেদন</span>}
                {report?.issues.some((s) => s.includes("HTTP 403")) && (
                  <span> · HTTP 403</span>
                )}
              </div>
              {feeds > 0 && (
                <div className="source-meta">
                  পোর্টাল ফিড · {bn(feeds)}টি লিংক
                </div>
              )}
              {manual > 0 && (
                <div className="source-meta">
                  অপারেটরের সংযোজন · {bn(manual)}টি লিংক
                </div>
              )}
              {(originals.length > 0 || linked.size > 0) && (
                <Button className="source-open" onClick={() => select(p.name)}>
                  প্রতিবেদন দেখুন ({bn(originals.length || linked.size)})
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
