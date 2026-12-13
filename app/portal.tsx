"use client";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./ui/tabs";
import { Choice } from "./ui/choice";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "./ui/collapsible";
import { ImpactFilter } from "./impact-filter";
import Launch from "./launch";
import { Button } from "./ui/button";

import AddLink from "./add-link";
import { RecentReports, Story, Markets, Links } from "./archive";
import { idsOf, ranked, regionOf } from "../lib/edition.js";
import areas from "../scripts/district-index.json";
type Scope = "bd" | "world" | "all";
import dynamic from "next/dynamic";
import { Calendar } from "./ui/calendar";
import RunPanel from "./run-panel";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  Clock3,
  CloudSun,
  ChartNoAxesCombined,
  Globe2,
  Info,
  LibraryBig,
  LocateFixed,
  LogOut,
  Map as MapIcon,
  MapPin,
  MapPinned,
  Maximize2,
  Minimize2,
  Newspaper,
  PanelRightClose,
  Share2,
  ShoppingBasket,
  Store,
  X,
} from "lucide-react";
import DayGraph from "./day-graph";
const ImpactChart = dynamic(() => import("./impact-chart"), { ssr: false });
import { weatherStops } from "../lib/weather-heat";
import SourcePanel from "./source-panel";
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient, type Session } from "@supabase/supabase-js";
import {
  bn,
  clock,
  colors,
  dayTitle,
  dhakaDay,
  label,
  metricNames,
  noNewsColor,
  places,
  unit,
  type Boundaries,
  type Impact,
  type Log,
  type Metric,
  type Mode,
  type NewsEvent,
} from "../lib/atlas";
import { sampleLog } from "../lib/sample";
import { exportImage } from "../lib/export";
const MapView = dynamic(() => import("./map"), { ssr: false });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const client = url && key ? createClient(url, key) : null;
type Section = "news" | "links" | "markets" | "weather" | "report";
type Selection = {
  type: "district" | "division" | "event" | "national";
  id: string;
} | null;
const impacts = Object.keys(label) as Impact[];
const sections = [
  ["news", "দিনের খবর", Newspaper],
  ["report", "বিশ্লেষণ", ChartNoAxesCombined],
  ["weather", "আবহাওয়া", CloudSun],
  ["markets", "বাজারদর", ShoppingBasket],
  ["links", "সব খবর", LibraryBig],
] as const;
const initialSection = (): Section => {
  const hash = location.hash.slice(1);
  return hash === "daily-report" || hash === "sources"
    ? "report"
    : (sections.find(([key]) => key === hash)?.[0] ?? "news");
};
export default function Portal() {
  const [day, setDay] = useState(""),
    [mapOpen, setMapOpen] = useState(false),
    [scope, setScope] = useState<Scope>("all"),
    [impact, setImpact] = useState<Impact | "all">("all"),
    [focusId, setFocusId] = useState(""),
    [publisher, setPublisher] = useState(""),
    [worldGeo, setWorldGeo] = useState<Boundaries | null>(null),
    [metric, setMetric] = useState<Metric>("max"),
    [geo, setGeo] = useState<Boundaries | null>(null),
    [log, setLog] = useState<Log | null>(null),
    [session, setSession] = useState<Session | null>(null),
    [demo, setDemo] = useState(false),
    [access, setAccess] = useState<{
      id: string;
      status: "allowed" | "denied" | "error";
    } | null>(null),
    [ready, setReady] = useState(false),
    [loginError, setLoginError] = useState(""),
    [status, setStatus] = useState(""),
    [mapError, setMapError] = useState(""),
    [choice, setChoice] = useState<Selection>(null),
    [refresh, setRefresh] = useState(0),
    [exporting, setExporting] = useState(false),
    [shareMsg, setShareMsg] = useState(""),
    [prepared, setPrepared] = useState<File | null>(null);
  const reloadDay = useCallback(() => setRefresh((x) => x + 1), []);
  const [section, setSection] = useState<Section>("news");
  const [chosenCity, setCity] = useState("");
  const hasScroll = log?.prices?.some(
    (p) => p.day === day && p.city === "portal",
  );
  const city =
    chosenCity && chosenCity !== "portal"
      ? chosenCity
      : hasScroll
        ? "portal"
        : (log?.prices?.find((p) => p.day === day && p.city !== "portal")
            ?.city ?? "dhaka");
  const [station, setStation] = useState("");
  const [maximized, setMaximized] = useState(false);
  const [highlight, setHighlight] = useState<string[]>([]);
  const [reset, setReset] = useState(0);
  const mode: Mode = section === "weather" ? "weather" : "news";
  const localOnly = section === "weather" || section === "markets";
  const world = !localOnly && scope === "world";
  const activeGeo = world ? worldGeo : geo;
  const pane = useRef<HTMLDivElement>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [firstLoad, setFirstLoad] = useState(false);
  const focusMap = useRef<HTMLButtonElement>(null);
  const mapCard = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const restore = () => {
      setSection(initialSection());
      setChoice(null);
      setPublisher("");
      setMaximized(false);
    };
    restore();
    window.addEventListener("hashchange", restore);
    return () => window.removeEventListener("hashchange", restore);
  }, []);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (
        e.key !== "Escape" ||
        e.defaultPrevented ||
        document.querySelector('[role="dialog"],[role="listbox"]')
      )
        return;
      if (maximized) {
        setMaximized(false);
        focusMap.current?.focus();
        return;
      }
      setChoice(null);
      setStation("");
      setHighlight([]);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [maximized]);
  useEffect(() => {
    pane.current?.scrollTo(0, 0);
    setHighlight([]);
  }, [day, section, scope, choice, impact, station]);
  useEffect(() => {
    if (!shareMsg) return;
    const timer = setTimeout(() => setShareMsg(""), 4500);
    return () => clearTimeout(timer);
  }, [shareMsg]);
  function navigate(next: Section) {
    if (next !== section) {
      const path = new URL(location.href);
      path.hash = next;
      path.searchParams.delete("event");
      history.pushState(null, "", path);
    }
    setSection(next);
    setMaximized(false);
    setChoice(null);
    setPublisher("");
    setStation("");
    setFocusId("");
    setImpact("all");
    setHighlight([]);
    pane.current?.scrollTo(0, 0);
  }
  function choose(
    type: "district" | "event" | "weather" | "markets",
    id: string,
  ) {
    setMaximized(false);
    if (type === "weather") setStation(id);
    else if (type === "markets") setCity(id);
    else {
      if (section !== "news") navigate("news");
      setChoice((old) =>
        old?.type === type && old.id === id ? null : { type, id },
      );
    }
    if (matchMedia("(max-width:900px)").matches)
      requestAnimationFrame(() =>
        pane.current?.scrollIntoView({ block: "start" }),
      );
  }
  function region(next: Scope) {
    setScope(next);
    setChoice(null);
    setImpact("all");
    setFocusId("");
    if (section === "links") navigate("news");
  }
  function toggleMap() {
    setMaximized(false);
    setMapOpen(!mapOpen);
    setScope(mapOpen ? "all" : "bd");
    setChoice(null);
    setStation("");
    setHighlight([]);
  }
  useEffect(() => {
    const target = new URL(location.href).searchParams.get("event");
    const desktop = !target && matchMedia("(min-width: 901px)").matches;
    setFocusId(target || "");
    setMapOpen(desktop);
    setScope(desktop ? "bd" : "all");
    const requested =
      new URL(location.href).searchParams.get("day") ||
      sessionStorage.getItem("return-day");
    sessionStorage.removeItem("return-day");
    const today = dhakaDay();
    setDay(
      requested &&
        /^\d{4}-\d\d-\d\d$/.test(requested) &&
        Number.isFinite(Date.parse(requested)) &&
        new Date(requested).toISOString().slice(0, 10) === requested &&
        requested <= today
        ? requested
        : today,
    );
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(
      location.hostname,
    );
    setDemo(!client && local);
    if (!client) {
      setReady(true);
      return;
    }
    const { data } = client.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const accountId = session?.user.id;
  const permitted =
    !!accountId && access?.id === accountId && access.status === "allowed";
  useEffect(() => {
    let active = true;
    if (client && accountId) {
      client
        .from("archive_readers")
        .select("email")
        .limit(1)
        .then(({ data, error }) => {
          if (active)
            setAccess({
              id: accountId,
              status: error ? "error" : data?.length ? "allowed" : "denied",
            });
        });
    }
    return () => {
      active = false;
    };
  }, [accountId, refresh]);
  useEffect(() => {
    if (!mapOpen || (world ? worldGeo : geo)) return;
    setMapError("");
    const controller = new AbortController();
    fetch(world ? "/world.geojson" : "/districts.geojson", {
      signal: controller.signal,
    })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(world ? setWorldGeo : setGeo)
      .catch(
        () =>
          !controller.signal.aborted &&
          setMapError("মানচিত্র লোড হয়নি। পৃষ্ঠা পুনরায় খুলুন।"),
      );
    return () => controller.abort();
  }, [mapOpen, world, geo, worldGeo]);
  useEffect(() => {
    if (log && focusId)
      document
        .getElementById("event-" + focusId)
        ?.scrollIntoView({ block: "center" });
  }, [log, focusId]);
  useEffect(() => {
    const focus = () => setRefresh((x) => x + 1);
    window.addEventListener("focus", focus);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") focus();
    }, 300000);
    return () => {
      window.removeEventListener("focus", focus);
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    setLog((old) => (old?.day === day ? old : null));
    setStatus("");
    if (!day) return;
    if (demo) {
      setLog(sampleLog(day));
      setFirstLoad(true);
      return;
    }
    const controller = new AbortController();
    setStatus("লোড হচ্ছে…");
    async function loadEdition() {
      try {
        // Operators must see a just-published link even while the public copy is cached.
        const query = permitted ? "?refresh=" + Date.now() : "";
        const response = await fetch("/api/editions/" + day + query, {
          signal: controller.signal,
          credentials: "omit",
        });
        if (!response.ok && response.status !== 404) throw Error();
        const edition: Log | null = response.ok ? await response.json() : null;
        if (controller.signal.aborted) return;
        setLog(edition);
        setStatus("");
      } catch {
        if (!controller.signal.aborted)
          setStatus("আর্কাইভ পড়া যায়নি। আবার চেষ্টা করুন।");
      }
    }
    void loadEdition().finally(() => {
      if (!controller.signal.aborted) setFirstLoad(true);
    });
    return () => controller.abort();
  }, [day, demo, refresh, permitted]);
  useEffect(() => {
    setPrepared(null);
    setShareMsg("");
  }, [mode, metric, log]);
  const login = async () => {
    if (day) sessionStorage.setItem("return-day", day);
    const result = await client?.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (result?.error)
      setLoginError("Google সাইন-ইন শুরু করা যায়নি। আবার চেষ্টা করুন।");
  };
  async function share() {
    if (!log || !geo) return;
    setExporting(true);
    try {
      const file =
        prepared ??
        (await exportImage(
          geo,
          { ...log, events: log.events.filter((e) => regionOf(e) === "bd") },
          mode,
          metric,
          demo,
        ));
      setPrepared(file);
      if (prepared && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        setShareMsg("ছবি শেয়ার হয়েছে।");
      } else {
        const href = URL.createObjectURL(file);
        const a = document.createElement("a");
        a.href = href;
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(href), 10000);
        setShareMsg(
          navigator.canShare?.({ files: [file] })
            ? "PNG তৈরি হয়েছে। সরাসরি শেয়ার করতে আবার চাপুন।"
            : "PNG ডাউনলোড হয়েছে।",
        );
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setShareMsg("ছবি তৈরি বা শেয়ার করা যায়নি।");
    } finally {
      setExporting(false);
    }
  }
  const changeDay = (value: string) => {
    setDay(value);
    setChoice(null);
    setPublisher("");
    setFocusId("");
    setCalendarOpen(false);
    const path = new URL(location.href);
    path.hash = section;
    path.searchParams.set("day", value);
    path.searchParams.delete("event");
    history.replaceState(null, "", path);
  };
  const move = (n: number) =>
    changeDay(
      new Date(Date.parse(day) + 86400000 * n).toISOString().slice(0, 10),
    );
  const visible = (log?.events ?? []).filter(
    (e) => scope === "all" || regionOf(e) === scope,
  );
  const events: NewsEvent[] = ranked(
    visible.filter((e) => impact === "all" || impact === e.impact),
  );
  const selected = events.filter((e) => {
    if (!choice) return true;
    if (choice.type === "event") return e.id === choice.id;
    if (choice.type === "district") return idsOf(e).includes(choice.id);
    if (choice.type === "national") return world ? e.global : e.national;
    return areas.some(
      (a) => idsOf(e).includes(a.id) && a.division.toLowerCase() === choice.id,
    );
  });
  const total = log?.articleLinks?.length ?? 0;
  const areaList = (
    world ? (worldGeo?.features.map((f) => f.properties) ?? []) : areas
  )
    .slice()
    .sort((a, b) => a.bn.localeCompare(b.bn, "bn"));
  const areaName =
    choice?.type === "district"
      ? areaList.find((a) => a.id === choice.id)?.bn
      : choice?.type === "division"
        ? places.find((p) => p[0] === choice.id)?.[1] + " বিভাগ"
        : choice?.type === "national"
          ? world
            ? "বিশ্বজুড়ে"
            : "জাতীয় ঘটনা"
          : choice
            ? "নির্বাচিত ঘটনা"
            : "";
  const locationIds =
    choice?.type === "district"
      ? [choice.id]
      : choice?.type === "division"
        ? areas
            .filter((a) => a.division.toLowerCase() === choice.id)
            .map((a) => a.id)
        : choice?.type === "event"
          ? selected.flatMap(idsOf)
          : [];
  const setPlace = (id: string) => {
    if (!id) setChoice(null);
    else if (id === "national") setChoice({ type: "national", id });
    else choose("district", id);
  };
  const mapSwitch = (
    <div className="switch" aria-label="সংবাদের এলাকা">
      {!mapOpen && (
        <Button aria-pressed={scope === "all"} onClick={() => region("all")}>
          সব অঞ্চল
        </Button>
      )}
      <Button aria-pressed={scope === "bd"} onClick={() => region("bd")}>
        <MapPinned />
        বাংলাদেশ
      </Button>
      <Button aria-pressed={world} onClick={() => region("world")}>
        <Globe2 />
        বিশ্ব
      </Button>
    </div>
  );
  const dateBar = (
    <div className="date-tools">
      <Button
        className="pick-date"
        onClick={() => setCalendarOpen(true)}
        aria-label={"তারিখ নির্বাচন, " + (day ? dayTitle(day) : "")}
      >
        <CalendarDays />
        <span>{day && dayTitle(day)}</span>
        <ChevronDown />
      </Button>
      <div className="arrows">
        <Button
          title="আগের দিন"
          aria-label="আগের দিন"
          disabled={!day}
          onClick={() => move(-1)}
        >
          <ChevronLeft />
        </Button>
        <Button
          className="today"
          disabled={day === dhakaDay()}
          onClick={() => changeDay(dhakaDay())}
        >
          আজ
        </Button>
        <Button
          title="পরের দিন"
          aria-label="পরের দিন"
          disabled={!day || day >= dhakaDay()}
          onClick={() => move(1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
  const news = log && (
    <>
      <div className="headline-row">
        <h1>
          {choice
            ? areaName
            : world
              ? "বিশ্বের খবর"
              : scope === "bd"
                ? "বাংলাদেশের খবর"
                : "দেশ ও বিশ্বের খবর"}
        </h1>
        {choice ? (
          <Button className="clear" onClick={() => setChoice(null)}>
            সব এলাকা <X />
          </Button>
        ) : (
          scope !== "all" && (
            <div className="area-select">
              <Choice
                icon={<MapPin />}
                label={world ? "দেশ বাছুন" : "জেলা বাছুন"}
                value="all"
                onChange={(id) => setPlace(id === "all" ? "" : id)}
                options={[
                  ["all", world ? "সব দেশ" : "সব জেলা"],
                  ["national", world ? "বিশ্বজুড়ে" : "জাতীয় ঘটনা"],
                  ...areaList.map((a) => [a.id, a.bn] as const),
                ]}
              />
            </div>
          )
        )}
      </div>
      <div className="tally" aria-live="polite">
        <span>
          <strong>{bn(selected.length)}</strong>টি ঘটনা
        </span>
        <span className="rule" />
        <Button onClick={() => navigate("links")}>
          দিনের সব খবর <b>{bn(total)}</b>
          <ArrowUpRight />
        </Button>
      </div>
      <ImpactFilter value={impact} onChange={setImpact} />
      {log.analysis === "collected" && (
        <p className="notice">সংবাদ সংগ্রহ হয়েছে। ঘটনা যাচাই চলছে।</p>
      )}
      {log.analysis === "partial" && (
        <p className="notice">কিছু সংবাদের যাচাই অসম্পূর্ণ।</p>
      )}
      {!selected.length && (
        <div className="quiet">
          <Info />
          <span>
            {choice ? areaName + " • " : ""}
            {impact !== "all"
              ? "এই প্রভাবে ঘটনা পাওয়া যায়নি।"
              : choice
                ? "এখানে যাচাইকৃত ঘটনা নেই।"
                : "এই দিনের জন্য এখনও কোনো ঘটনা নিশ্চিত হয়নি।"}
          </span>
          {choice || impact !== "all" ? (
            <Button
              onClick={() => {
                setImpact("all");
                setChoice(null);
              }}
            >
              সব দেখুন
            </Button>
          ) : (
            <Button onClick={() => move(-1)}>আগের দিন</Button>
          )}
        </div>
      )}
      {!choice && !visible.length && impact === "all" && (
        <RecentReports log={log} scope={scope} />
      )}
      <div className="stories">
        {selected.map((e) => (
          <Story
            key={
              e.id + ":" + String(focusId === e.id || choice?.type === "event")
            }
            item={e}
            day={day}
            opened={focusId === e.id || choice?.type === "event"}
            highlight={setHighlight}
          />
        ))}
      </div>
    </>
  );
  const mapLegend =
    section === "weather" ? (
      <div className="weather-scale">
        <strong>
          {metricNames[metric]} ({unit(metric).trim()})
        </strong>
        <div
          className="weather-ramp"
          style={{
            background:
              "linear-gradient(90deg," +
              weatherStops(metric)
                .map((s) => s[1])
                .join(",") +
              ")",
          }}
        />
        <div className="weather-ticks">
          {weatherStops(metric).map(([value], i, stops) => (
            <span key={value}>
              {i === 0 && metric !== "rain" ? "≤" : ""}
              {bn(value)}
              {i === stops.length - 1 ? "+" : ""}
            </span>
          ))}
        </div>
      </div>
    ) : section === "markets" ? (
      <div className="market-key">
        <Store /> বাজারদর দেখতে শহর বাছুন
      </div>
    ) : (
      <div className="legend" aria-label="মানচিত্রের রং">
        {impacts.map((k) => (
          <span className="legend-item" key={k}>
            <i style={{ background: colors[k] }} />
            {label[k]}
          </span>
        ))}
        <span className="legend-item">
          <i style={{ background: noNewsColor }} />
          তথ্য নেই
        </span>
      </div>
    );
  return (
    <Tabs
      value={section}
      onValueChange={(s) => navigate(s as Section)}
      className={
        "desk" + (mapOpen ? " with-map" : "") + (maximized ? " map-focus" : "")
      }
    >
      <Launch loaded={firstLoad && (!mapOpen || !!activeGeo || !!mapError)} />
      <header className="top">
        <Button
          className="brand"
          onClick={() => navigate("news")}
          aria-label="হালচাল, দিনের খবর"
        >
          <img src="/halchal.svg" width="54" height="54" alt="" />
          <span>হালচাল</span>
        </Button>
        <TabsList
          className="navigation"
          variant="line"
          aria-label="দিনের বিভাগ"
        >
          {sections.map(([id, text, Icon]) => (
            <TabsTrigger value={id} key={id}>
              <Icon />
              {text}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="tools">
          <Button
            className="toggle-map"
            aria-expanded={mapOpen}
            onClick={toggleMap}
          >
            {mapOpen ? <PanelRightClose /> : <MapIcon />}
            {mapOpen ? "ম্যাপ বন্ধ করুন" : "ম্যাপ দেখুন"}
          </Button>
          {demo ? (
            <small>ডেমো</small>
          ) : session ? (
            <Button
              className="login"
              aria-label="সাইন আউট"
              title="সাইন আউট"
              onClick={() => client?.auth.signOut()}
            >
              <LogOut />
            </Button>
          ) : client && ready ? (
            <Button
              className="login"
              title="সাইন ইন"
              aria-label="সাইন ইন"
              onClick={login}
            >
              <CircleUserRound />
            </Button>
          ) : null}
        </div>
      </header>
      <Dialog open={calendarOpen} onOpenChange={setCalendarOpen}>
        <DialogContent
          aria-describedby={undefined}
          className="picker"
          showCloseButton={false}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            document.querySelector<HTMLButtonElement>(".pick-date")?.focus();
          }}
        >
          <div className="calendar-block">
            <header>
              <DialogTitle>তারিখ বাছুন</DialogTitle>
              <Button
                aria-label="ক্যালেন্ডার বন্ধ করুন"
                onClick={() => setCalendarOpen(false)}
              >
                <X />
              </Button>
            </header>
            {day && <Calendar key={day} day={day} onSelect={changeDay} />}
          </div>
        </DialogContent>
      </Dialog>
      <main className="workspace">
        <section className="reading" aria-label="দিনের তথ্য">
          <div className="reading-top">
            {dateBar}
            {!mapOpen && !localOnly && section !== "links" && mapSwitch}
          </div>
          <TabsContent
            value={section}
            className="feed"
            ref={pane}
            tabIndex={0}

            aria-label="নির্বাচিত বিভাগের তথ্য"
          >
            {loginError && <p role="alert">{loginError}</p>}
            {session &&
              access?.id === session.user.id &&
              access.status === "denied" && (
                <p>এই অ্যাকাউন্টে প্রকাশের অনুমতি নেই।</p>
              )}
            {demo && <p>স্থানীয় ডেমো · কাল্পনিক তথ্য</p>}
            {section === "links" && permitted && session && (
              <AddLink
                token={session.access_token}
                day={day}
                saved={(date) => {
                  changeDay(date);
                  reloadDay();
                }}
              />
            )}
            {!log && (
              <div className="empty" role="status">
                <CalendarDays />
                <h2>{status || "এই দিনের তথ্য এখনও পাওয়া যায়নি।"}</h2>
                {day && !status && (
                  <Button onClick={() => move(-1)}>আগের দিন দেখুন</Button>
                )}
                {status && status !== "লোড হচ্ছে…" && (
                  <Button onClick={reloadDay}>আবার চেষ্টা করুন</Button>
                )}
              </div>
            )}
            {section === "news" && news}
            {section === "links" && log && (
              <Links
                key={day}
                log={log}
                publisher={publisher}
                change={setPublisher}
              />
            )}
            {section === "markets" && log && (
              <Markets log={log} city={city} setCity={setCity} />
            )}
            {section === "weather" && log && (
              <section className="weather-tools">
                <div className="headline-row">
                  <h1>আবহাওয়া</h1>
                  <Choice
                    label="পরিমাপ"
                    value={metric}
                    onChange={(v) => setMetric(v as Metric)}
                    options={Object.entries(metricNames)}
                  />
                </div>
                <p className="heat-caption">
                  {bn(log.weather.filter((w) => w[metric] !== null).length)}টি
                  স্থানের মডেলভিত্তিক হিসাব। মধ্যবর্তী এলাকার রং আনুমানিক।
                </p>
                {station && (
                  <Button className="clear" onClick={() => setStation("")}>
                    সব স্থান <X />
                  </Button>
                )}
                <div className="weather-cards">
                  {log.weather
                    .filter((w) => !station || w.id === station)
                    .map((w) => (
                      <Button
                        key={w.id}
                        className="station"
                        onClick={() => setStation(station ? "" : w.id)}
                      >
                        <span>
                          <CloudSun />
                          {w.name}
                        </span>
                        <strong>
                          {w[metric] === null
                            ? "তথ্য নেই"
                            : bn(w[metric]!) + unit(metric)}
                        </strong>
                        <small>
                          {(["max", "min", "rain"] as Metric[])
                            .filter((k) => k !== metric)
                            .map(
                              (k) =>
                                metricNames[k] +
                                " " +
                                (w[k] === null ? "—" : bn(w[k]!) + unit(k)),
                            )
                            .join(" · ")}
                        </small>
                      </Button>
                    ))}
                </div>
              </section>
            )}
            {section === "report" && (
              <>
                {log && (
                  <>
                    <div className="headline-row">
                      <h1>দিনের বিশ্লেষণ</h1>
                      <span>
                        {world
                          ? "বিশ্ব"
                          : scope === "bd"
                            ? "বাংলাদেশ"
                            : "সব অঞ্চল"}
                      </span>
                    </div>
                    <ImpactChart
                      events={visible}
                      day={day}
                      links={log.articleLinks ?? []}
                    />
                    {!world && (
                      <DayGraph
                        log={{
                          ...log,
                          events: visible.filter((e) => regionOf(e) === "bd"),
                        }}
                        select={(id) => {
                          navigate("news");
                          setScope("bd");
                          setChoice({
                            type: id === "national" ? "national" : "division",
                            id,
                          });
                        }}
                      />
                    )}
                    <section className="meta">
                      <h2>আর্কাইভের অবস্থা</h2>
                      <p>
                        তথ্যসীমা {clock(log.cutoff)} · হালনাগাদ{" "}
                        {dayTitle(dhakaDay(new Date(log.updated)))}{" "}
                        {clock(log.updated)}
                      </p>
                      {log.issues.map((s, i) => (
                        <p key={i}>{s}</p>
                      ))}
                    </section>
                  </>
                )}
                <SourcePanel
                  log={log}
                  day={day}
                  demo={demo}
                  select={(name) => {
                    navigate("links");
                    setPublisher(name);
                  }}
                />
              </>
            )}
            {session && permitted && (
              <Collapsible className="operator">
                <CollapsibleTrigger>অপারেটরের কাজ</CollapsibleTrigger>
                <CollapsibleContent forceMount>
                  <RunPanel
                    key={day}
                    day={day}
                    token={session.access_token}
                    done={reloadDay}
                  />
                </CollapsibleContent>
              </Collapsible>
            )}
          </TabsContent>
          {log && (
            <footer className="edition-status">
              <span className="stage">
                <i />
                {log.stage === "partial" ? "চলতি সংস্করণ" : "পূর্ণ দিনের সংস্করণ"}
              </span>
              <Button onClick={() => navigate("report")}>
                <Clock3 />
                হালনাগাদ{" "}
                {clock(
                  log.linksUpdated && log.linksUpdated > log.updated
                    ? log.linksUpdated
                    : log.updated,
                )}
                <ChevronRight />
              </Button>
            </footer>
          )}
        </section>
        {mapOpen && (
          <section
            ref={mapCard}
            className="map-card"
            aria-label="ইন্টার‍্যাক্টিভ ম্যাপ"
          >
            <div className="mapbar">
              {!localOnly ? (
                mapSwitch
              ) : (
                <strong>
                  {section === "markets"
                    ? "বিভাগীয় বাজার"
                    : metricNames[metric]}
                </strong>
              )}
              <div className="map-actions">
                {!world && section !== "markets" && (
                  <Button
                    title="ছবি শেয়ার"
                    aria-label="ছবি শেয়ার"
                    className="share"
                    disabled={!geo || !log || exporting}
                    onClick={share}
                  >
                    <Share2 />
                  </Button>
                )}
                <Button
                  aria-label="ম্যাপ আগের অবস্থায় আনুন"
                  title="ম্যাপ আগের অবস্থায় আনুন"
                  onClick={() => {
                    setReset((n) => n + 1);
                    setChoice(null);
                    setStation("");
                    setHighlight([]);
                  }}
                >
                  <LocateFixed />
                </Button>
                <Button
                  ref={focusMap}
                  aria-label={maximized ? "স্বাভাবিক পর্দা" : "পূর্ণ পর্দা"}
                  title={maximized ? "স্বাভাবিক পর্দা" : "পূর্ণ পর্দা"}
                  onClick={() => setMaximized(!maximized)}
                >
                  {maximized ? <Minimize2 /> : <Maximize2 />}
                </Button>
              </div>
            </div>
            {activeGeo ? (
              <MapView
                key={[world, reset].join("/")}
                geo={activeGeo}
                world={world}
                mode={mode}
                metric={metric}
                log={log ? { ...log, events } : null}
                choose={choose}
                market={section === "markets" ? city : undefined}
                station={station}
                highlight={highlight.length ? highlight : locationIds}
              />
            ) : (
              <p className="map-loading">{mapError || "মানচিত্র লোড হচ্ছে…"}</p>
            )}
            {shareMsg && (
              <p className="toast" role="status">
                {shareMsg}
              </p>
            )}
            <div className="map-foot">
              {mapLegend}
              <div className="credit">
                <a href="/map-attribution.txt" target="_blank" rel="noreferrer">
                  {world ? "Natural Earth" : "BBS / OCHA · geoBoundaries"}
                </a>
                {section === "weather" && (
                  <a
                    href="https://open-meteo.com/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {" "}
                    · Open-Meteo
                  </a>
                )}
              </div>
            </div>
          </section>
        )}
      </main>
    </Tabs>
  );
}
