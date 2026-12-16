"use client";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./ui/tabs";
import { Choice } from "./ui/choice";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "./ui/collapsible";
import { ImpactFilter } from "./impact-filter";
import Launch from "./launch";
import { useMarketPrices } from "./use-market-prices";
import { Button } from "./ui/button";
import { Sidebar } from "./ui/sidebar";

import AddLink from "./add-link";
import { RecentReports, Story, Markets, Links } from "./archive";
import { idsOf, ranked, regionOf } from "../lib/edition.js";
import areas from "../scripts/district-index.json";
import FrontPage from "./front-page";
import {
  QuickFilter,
  ReaderSettings,
  usePreference,
  readPreferences,
} from "./reader-controls";
import { articleTopic, filterEdition, type Scope } from "../lib/newsroom";
import dynamic from "next/dynamic";
import { DatePicker } from "./date-picker";
import { resetReadingPosition, useSmoothScroll } from "./smooth-scroll";
import Profile from "./profile";
import RunPanel from "./run-panel";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Clock3,
  CloudSun,
  ChartNoAxesCombined,
  Globe2,
  Info,
  LibraryBig,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  MapPinned,
  Maximize2,
  Minimize2,
  ArrowLeft,
  LayoutGrid,
  Search,
  Earth,
  Layers3,
  Share2,
  ShoppingBasket,
  Store,
  X,
} from "lucide-react";
import DayGraph from "./day-graph";
const ImpactChart = dynamic(() => import("./impact-chart"), { ssr: false });
import { weatherStops } from "../lib/weather-heat";
import SourcePanel from "./source-panel";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  ["news", "এক নজরে", ChartNoAxesCombined],
  ["weather", "আবহাওয়া", CloudSun],
  ["markets", "বাজারদর", ShoppingBasket],
  ["links", "সব খবর", LibraryBig],
] as const;
const initialSection = (): Section => {
  const hash = location.hash.slice(1);
  return ["daily-report", "sources", "report"].includes(hash)
    ? "report"
    : (sections.find(([key]) => key === hash)?.[0] ?? "news");
};
export default function Portal() {
  useSmoothScroll();
  const preference = usePreference();
  const { tone } = preference;
  const [topic, setTopic] = useState("");
  const [day, setDay] = useState(""),
    [mapOpen, setMapOpen] = useState(false),
    [scope, setScope] = useState<Scope>("all"),
    [impact, setImpact] = useState<Impact | "all">("all"),
    [focusId, setFocusId] = useState(""),
    [publisher, setPublisher] = useState(""),
    [worldGeo, setWorldGeo] = useState<Boundaries | null>(null),
    [metric, setMetric] = useState<Metric>("max"),
    [geo, setGeo] = useState<Boundaries | null>(null),
    [rawLog, setLog] = useState<Log | null>(null),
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
  const log = useMemo(
    () => rawLog && filterEdition(rawLog, scope, tone),
    [rawLog, scope, tone],
  );
  const topics = useMemo(
    () =>
      Array.from(
        new Set([
          ...(log?.events.map((e) => e.topic || "অন্যান্য") ?? []),
          ...(log?.articleLinks?.map(articleTopic) ?? []),
        ]),
      ),
    [log],
  );
  const reloadDay = useCallback(() => setRefresh((x) => x + 1), []);
  const [section, setSection] = useState<Section>("news");
  const [chosenCity, setCity] = useState("");
  const market = useMarketPrices(
    log,
    section === "markets" && !demo,
    chosenCity,
  );
  const [station, setStation] = useState("");
  const [maximized, setMaximized] = useState(false);
  const [highlight, setHighlight] = useState<string[]>([]);
  const [reset, setReset] = useState(0);
  const mode: Mode = section === "weather" ? "weather" : "news";
  const localOnly = section === "weather" || section === "markets";
  const world = !localOnly && scope === "world";
  const worldMap = !localOnly && scope !== "bd";
  const activeGeo = worldMap ? worldGeo : geo;
  const pane = useRef<HTMLDivElement>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [firstLoad, setFirstLoad] = useState(false);
  const focusMap = useRef<HTMLButtonElement>(null);
  const mapCard = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const restore = () => {
      const params = new URLSearchParams(location.search);
      const region = params.get("scope");
      let saved;
      try {
        saved = readPreferences();
      } catch {
        /* Settings remain session-only. */
      }
      setScope(
        region === "world" || region === "bd" || region === "all"
          ? region
          : (saved?.region ?? "all"),
      );
      const view = params.get("view");
      setMapOpen(
        view ? view === "map" : !params.has("event") && saved?.view === "map",
      );
      setSection(initialSection());
      setImpact("all");
      setTopic("");
      setChoice(null);
      setPublisher("");
      setMaximized(false);
    };
    restore();
    window.addEventListener("hashchange", restore);
    return () => window.removeEventListener("hashchange", restore);
  }, []);
  useEffect(() => {
    if (!day) return;
    const path = new URL(location.href);
    if (mapOpen) path.searchParams.set("view", "map");
    else if (preference.values.view === "map")
      path.searchParams.set("view", "normal");
    else path.searchParams.delete("view");
    if (scope !== "all") path.searchParams.set("scope", scope);
    else if (preference.values.region !== "all")
      path.searchParams.set("scope", "all");
    else path.searchParams.delete("scope");
    if (!focusId) path.searchParams.delete("event");
    if (location.href !== path.href) history.replaceState(null, "", path);
  }, [
    day,
    scope,
    mapOpen,
    focusId,
    preference.values.view,
    preference.values.region,
  ]);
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
    resetReadingPosition(pane.current);
    setHighlight([]);
  }, [day, section, scope, choice, impact, topic, tone, mapOpen, station]);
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
    setTopic("");
    setHighlight([]);
    resetReadingPosition(pane.current);
  }
  function choose(
    type: "district" | "event" | "weather" | "markets",
    id: string,
  ) {
    setMaximized(false);
    if (type === "district" && id === "BD" && scope === "all") {
      region("bd");
      if (section !== "news") navigate("news");
      return;
    }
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
    setTopic("");
    setPublisher("");
  }
  function toggleMap() {
    setFocusId("");
    setMaximized(false);
    setMapOpen(!mapOpen);

    setChoice(null);
    setStation("");
    setHighlight([]);
  }
  useEffect(() => {
    const target = new URL(location.href).searchParams.get("event");
    setFocusId(target || "");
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
      if (s && sessionStorage.getItem("halchal:open-profile")) {
        sessionStorage.removeItem("halchal:open-profile");
        setProfileOpen(true);
      }
      if (!s) setProfileOpen(false);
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
    if (!mapOpen || (worldMap ? worldGeo : geo)) return;
    setMapError("");
    const controller = new AbortController();
    fetch(worldMap ? "/world.geojson" : "/districts.geojson", {
      signal: controller.signal,
    })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(worldMap ? setWorldGeo : setGeo)
      .catch(
        () =>
          !controller.signal.aborted &&
          setMapError("মানচিত্র লোড হয়নি। পৃষ্ঠা পুনরায় খুলুন।"),
      );
    return () => controller.abort();
  }, [mapOpen, worldMap, geo, worldGeo]);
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
  }, [mode, metric, log, impact, topic]);
  const login = async () => {
    setLoginError("");
    sessionStorage.setItem("halchal:open-profile", "1");
    if (day) sessionStorage.setItem("return-day", day);
    const result = await client?.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (result?.error) {
      sessionStorage.removeItem("halchal:open-profile");
      setLoginError("Google সাইন-ইন শুরু করা যায়নি। আবার চেষ্টা করুন।");
    }
  };
  async function share() {
    if (!log || !geo) return;
    setExporting(true);
    try {
      const file =
        prepared ??
        (await exportImage(
          geo,
          { ...log, events: events.filter((e) => regionOf(e) === "bd") },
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
    setTopic("");
    setChoice(null);
    setPublisher("");
    setFocusId("");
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
  const visible = log?.events ?? [];
  const events: NewsEvent[] = ranked(
    visible.filter(
      (e) =>
        (impact === "all" || impact === e.impact) &&
        (!topic || (e.topic || "অন্যান্য") === topic),
    ),
  );
  const mapEvents = worldMap
    ? events.map((e) =>
        regionOf(e) === "bd" ? { ...e, countries: ["BD"] } : e,
      )
    : events;
  const selected = events.filter((e) => {
    if (!choice) return true;
    if (choice.type === "event") return e.id === choice.id;
    if (choice.type === "district")
      return choice.id === "BD"
        ? regionOf(e) === "bd"
        : idsOf(e).includes(choice.id);
    if (choice.type === "national") return world ? e.global : e.national;
    return areas.some(
      (a) => idsOf(e).includes(a.id) && a.division.toLowerCase() === choice.id,
    );
  });
  const total = log?.articleLinks?.length ?? 0;
  const areaList = (
    worldMap
      ? (worldGeo?.features
          .map((f) => f.properties)
          .filter((p) => scope !== "world" || p.id !== "BD") ?? [])
      : areas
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
  function applyFilter(category: string, value: Impact | "all") {
    if (section !== "news") navigate("news");
    setTopic(category);
    setImpact(value);
    setChoice(null);
    setFocusId("");
    if (matchMedia("(max-width:900px)").matches) window.scrollTo(0, 0);
  }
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
        <Button onClick={() => navigate("report")}>
          প্রভাব ও সূত্র <ArrowUpRight />
        </Button>
      </div>
      {tone === "all" && <ImpactFilter value={impact} onChange={setImpact} />}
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
          {choice || impact !== "all" || topic || tone !== "all" ? (
            <Button
              onClick={() => {
                setImpact("all");
                setTopic("");
                if (!choice && impact === "all" && !topic)
                  preference.update("all");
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
      {!choice && !selected.length && (
        <RecentReports
          log={{
            ...log,
            articleLinks: log.articleLinks?.filter(
              (a) =>
                (impact === "all" || (a.impact ?? "unknown") === impact) &&
                (!topic || articleTopic(a) === topic),
            ),
          }}
          scope={scope}
        />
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
  function searchNews() {
    setSidebarOpen(false);
    navigate("links");
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLInputElement>("#links input[type=search]")
        ?.focus(),
    );
  }
  const viewHint = mapOpen ? "সাধারণ ভিউতে দেখুন" : "ম্যাপ ভিউতে দেখুন";
  return (
    <Tabs
      value={section === "report" ? "news" : section}
      onValueChange={(s) => navigate(s as Section)}
      className={
        "desk" +
        (section === "news" && !mapOpen ? " home" : "") +
        (mapOpen ? " with-map" : "") +
        (maximized ? " map-focus" : "")
      }
    >
      <Launch loaded={firstLoad && (!mapOpen || !!activeGeo || !!mapError)} />
      <header className="masthead">
        <div className="mobile-tools">
          <Button
            role="switch"
            aria-checked={mapOpen}
            aria-label="ম্যাপ ভিউ"
            title={viewHint}
            onClick={toggleMap}
          >
            {mapOpen ? <LayoutGrid /> : <MapIcon />}
          </Button>
          <Button onClick={searchNews} aria-label="খবর খুঁজুন" title="খবর খুঁজুন">
            <Search />
          </Button>
        </div>
        <div className="masthead-left date-tools">
          <DatePicker key={day} day={day} onSelect={changeDay} onMove={move} />
        </div>
        <Button
          className="brand"
          onClick={() => navigate("news")}
          aria-label="হালচাল, এক নজরে"
        >
          <Globe2 className="brand-mark" fill="none" />
          <span>হালচাল</span>
        </Button>
        <Sidebar open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <div className="masthead-right">
            <div className="edition-area">
              {sidebarOpen && <h3>সংস্করণ</h3>}
              <Choice
                label="সংস্করণ"
                value={scope}
                onChange={(value) => {
                  region(value as Scope);
                  setSidebarOpen(false);
                }}
                icon={
                  scope === "bd" ? (
                    <MapPinned />
                  ) : scope === "world" ? (
                    <Earth />
                  ) : (
                    <Layers3 />
                  )
                }
                options={[
                  ["all", "সব অঞ্চল"],
                  ["bd", "বাংলাদেশ"],
                  ["world", "আন্তর্জাতিক"],
                ]}
              />
              {sidebarOpen && <h3>ভিউ মোড</h3>}
              <Button
                className="view-toggle"
                role="switch"
                aria-checked={mapOpen}
                aria-label="ম্যাপ ভিউ"
                title={viewHint}
                onClick={() => {
                  toggleMap();
                  setSidebarOpen(false);
                }}
              >
                {sidebarOpen ? (
                  <>
                    <span>
                      <LayoutGrid />
                      সাধারণ
                    </span>
                    <span>
                      <MapIcon />
                      ম্যাপ
                    </span>
                  </>
                ) : (
                  <>
                    <LayoutGrid />
                    <MapIcon />
                  </>
                )}
              </Button>
            </div>
            <div className="nav-actions">
              <QuickFilter
                topics={topics}
                topic={topic}
                impact={impact}
                tone={tone}
                apply={(category, value) => {
                  setSidebarOpen(false);
                  applyFilter(category, value);
                }}
              />
              <Button
                className="nav-search"
                title="খবর খুঁজুন"
                aria-label="খবর খুঁজুন"
                onClick={searchNews}
              >
                <Search />
                {sidebarOpen && "খবর খুঁজুন"}
              </Button>
              <Profile
                session={session}
                ready={ready}
                demo={demo}
                canLogin={!!client}
                access={access?.id === accountId ? access?.status : undefined}
                activeFilter={tone !== "all"}
                open={profileOpen}
                onOpenChange={(open) => {
                  setSidebarOpen(false);
                  setProfileOpen(open);
                }}
                login={login}
                logout={async () => {
                  const result = await client?.auth.signOut();
                  setProfileOpen(false);
                  setLoginError(
                    result?.error ? "সাইন আউট করা যায়নি। আবার চেষ্টা করুন।" : "",
                  );
                }}
                settings={() => {
                  setSidebarOpen(false);
                  setSettingsOpen(true);
                }}
              >
                {permitted && <h2>প্রকাশনার কাজ · {day && dayTitle(day)}</h2>}
                {permitted && session && (
                  <AddLink
                    token={session.access_token}
                    day={day}
                    saved={(date) => {
                      changeDay(date);
                      reloadDay();
                    }}
                  />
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
              </Profile>
            </div>
          </div>
        </Sidebar>
        <TabsList
          className="navigation"
          variant="line"
          aria-label="দিনের বিভাগ"
        >
          {sections.map(([id, text, Icon]) => (
            <TabsTrigger
              value={id}
              key={id}
              onClick={
                id === "news" && section === "report"
                  ? () => navigate("news")
                  : undefined
              }
            >
              <Icon />
              {text}
            </TabsTrigger>
          ))}
        </TabsList>
      </header>
      <ReaderSettings
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        {...preference}
        onView={(v) => {
          if (v !== mapOpen) toggleMap();
        }}
        onRegion={region}
        onTone={() => {
          setChoice(null);
          setImpact("all");
          setTopic("");
          setPublisher("");
        }}
      />

      <main className="workspace">
        <section className="reading" aria-label="দিনের তথ্য">
          <TabsContent
            value={section === "report" ? "news" : section}
            className="feed"
            ref={pane}
            tabIndex={0}

            aria-label="নির্বাচিত বিভাগের তথ্য"
          >
            {loginError && <p role="alert">{loginError}</p>}
            {demo && <p>স্থানীয় ডেমো · কাল্পনিক তথ্য</p>}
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
            {!localOnly &&
              (tone !== "all" ||
                (section === "news" && (!!topic || impact !== "all"))) && (
                <div className="active-filters">
                  {tone !== "all" && (
                    <Button onClick={() => preference.update("all")}>
                      শুধু {label[tone]} খবর
                      <X />
                    </Button>
                  )}
                  {section === "news" && topic && (
                    <Button onClick={() => setTopic("")}>
                      {topic}
                      <X />
                    </Button>
                  )}
                  {section === "news" && impact !== "all" && (
                    <Button onClick={() => setImpact("all")}>
                      {label[impact]}
                      <X />
                    </Button>
                  )}
                </div>
              )}
            {section === "news" &&
              log &&
              (mapOpen ? (
                news
              ) : (
                <FrontPage
                  key={[day, scope, tone, topic, impact, focusId].join("/")}
                  log={log}
                  impact={impact}
                  topic={topic}
                  focusId={focusId}
                  topics={topics}
                  filter={applyFilter}
                  canFilterImpact={tone === "all"}
                  reset={() => {
                    if (!topic && impact === "all") {
                      if (tone !== "all") preference.update("all");
                      else region("all");
                    }
                    setTopic("");
                    setImpact("all");
                  }}
                  showLinks={() => navigate("links")}
                  showAnalysis={() => navigate("report")}
                />
              ))}
            {section === "links" && log && (
              <Links
                key={[day, scope, tone].join("/")}
                filtered={tone !== "all"}
                log={log}
                publisher={publisher}
                change={setPublisher}
              />
            )}
            {section === "markets" && log && (
              <Markets log={log} market={market} setCity={setCity} />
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
                  বাংলাদেশের{" "}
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
                <Button
                  className="return-overview"
                  onClick={() => navigate("news")}
                >
                  <ArrowLeft /> এক নজরে ফিরুন
                </Button>
                {log && (
                  <>
                    <div className="headline-row">
                      <h1>প্রভাব ও সূত্র</h1>
                      <span>
                        {world
                          ? "বিশ্ব"
                          : scope === "bd"
                            ? "বাংলাদেশ"
                            : "সব অঞ্চল"}
                      </span>
                    </div>
                    <ImpactChart
                      key={[day, scope, tone].join("/")}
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
                          setMapOpen(true);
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
          </TabsContent>
          {log && (section !== "news" || mapOpen) && (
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
            data-lenis-prevent=""
            className="map-card"
            aria-label="ইন্টার‍্যাক্টিভ ম্যাপ"
          >
            <div className="mapbar">
              {!localOnly ? (
                <strong>
                  {world
                    ? "আন্তর্জাতিক"
                    : scope === "all"
                      ? "দেশ ও বিশ্ব"
                      : "বাংলাদেশ"}
                </strong>
              ) : (
                <strong>
                  {section === "markets"
                    ? "বিভাগীয় বাজার"
                    : metricNames[metric]}
                </strong>
              )}
              <div className="map-actions">
                {!worldMap && section !== "markets" && (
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
                key={[worldMap, reset].join("/")}
                geo={activeGeo}
                world={worldMap}
                mode={mode}
                metric={metric}
                log={log ? { ...log, events: mapEvents } : null}
                choose={choose}
                market={section === "markets" ? market.city : undefined}
                station={station}
                highlight={
                  worldMap &&
                  highlight.some((id) => areas.some((a) => a.id === id))
                    ? ["BD"]
                    : highlight.length
                      ? highlight
                      : locationIds
                }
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
                  {worldMap ? "Natural Earth" : "BBS / OCHA · geoBoundaries"}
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
