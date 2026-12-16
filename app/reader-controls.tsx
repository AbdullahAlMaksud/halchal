import { useEffect, useState } from "react";
import {
  Check,
  SlidersHorizontal,
  X,
  Sun,
  Moon,
  Monitor,
  RotateCcw,
  Map,
  LayoutGrid,
} from "lucide-react";
import { type Impact, label } from "@/lib/atlas";
import type { Tone, Scope } from "@/lib/newsroom";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { ImpactFilter } from "./impact-filter";
import { Button } from "./ui/button";

const options = {
  theme: { light: "আলো", dark: "অন্ধকার", system: "সিস্টেম" },
  palette: {
    red: "লাল",
    crimson: "গাঢ় লাল",
    gray: "ধূসর",
    black: "কালো",
    blue: "নীল",
    green: "সবুজ",
    purple: "বেগুনি",
    orange: "কমলা",
  },
  size: { small: "ছোট", normal: "স্বাভাবিক", large: "বড়", largest: "আরও বড়" },
  font: { mixed: "দুই ফন্ট", noto: "নটো সেরিফ", purno: "পূর্ণ" },
  view: { normal: "সাধারণ", map: "ম্যাপ" },
  region: { all: "সব অঞ্চল", bd: "বাংলাদেশ", world: "আন্তর্জাতিক" },
  tone: {
    all: "সব ধরনের খবর",
    positive: "শুধু ইতিবাচক খবর",
    negative: "শুধু নেতিবাচক খবর",
  },
} as const;
type Preferences = { [K in keyof typeof options]: keyof (typeof options)[K] };
const defaults: Preferences = {
  theme: "light",
  palette: "red",
  size: "normal",
  font: "mixed",
  view: "normal",
  region: "all",
  tone: "all",
};
const key = "halchal:reader";
const symbols = {
  light: Sun,
  dark: Moon,
  system: Monitor,
  normal: LayoutGrid,
  map: Map,
};
export function readPreferences(): Preferences {
  const saved = JSON.parse(localStorage.getItem(key) || "{}");
  const values = { ...defaults };
  for (const k of Object.keys(options) as (keyof Preferences)[]) {
    const v =
      saved?.[k] ??
      (k === "tone" ? localStorage.getItem("halchal:impact") : null);
    if (typeof v === "string" && Object.hasOwn(options[k], v))
      Object.assign(values, { [k]: v });
  }
  return values;
}
export function usePreference() {
  const [values, setValues] = useState(defaults);
  const [error, setError] = useState(false);
  useEffect(() => {
    try {
      setValues(readPreferences());
    } catch {
      setError(true);
    }
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    const media = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      root.dataset.theme =
        values.theme === "system"
          ? media.matches
            ? "dark"
            : "light"
          : values.theme;
      root.dataset.palette = values.palette;
      root.dataset.size = values.size;
      root.dataset.font = values.font;
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [values]);
  function save(changes: Partial<Preferences>) {
    const next = { ...values, ...changes };
    setValues(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setError(false);
    } catch {
      setError(true);
    }
  }
  return {
    values,
    save,
    error,
    tone: values.tone,
    update: (tone: Tone) => save({ tone }),
  };
}
export function ReaderSettings({
  open,
  onOpenChange,
  values,
  save,
  error,
  onView,
  onRegion,
  onTone,
}: ReturnType<typeof usePreference> & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onView: (map: boolean) => void;
  onRegion: (region: Scope) => void;
  onTone: () => void;
}) {
  function select(changes: Partial<Preferences>) {
    if (changes.tone) onTone();
    if (changes.view) onView(changes.view === "map");
    if (changes.region) onRegion(changes.region);
    save(changes);
  }
  function group(field: keyof Preferences, title: string) {
    return (
      <fieldset className={"pref " + field}>
        <legend>{title}</legend>
        <div>
          {Object.entries(options[field]).map(([id, text]) => {
            const Icon =
              field === "theme" || field === "view"
                ? symbols[id as keyof typeof symbols]
                : undefined;
            return (
              <button
                key={id}
                aria-pressed={values[field] === id}
                onClick={() => select({ [field]: id })}
              >
                {Icon && <Icon />}
                {field === "palette" && (
                  <i data-palette={id}>{values[field] === id && <Check />}</i>
                )}
                {text}
              </button>
            );
          })}
        </div>
      </fieldset>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="reader-dialog preferences-dialog"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          const target =
            document.querySelector<HTMLButtonElement>(".profile-settings") ??
            document.querySelector<HTMLButtonElement>(".profile-trigger");
          target?.focus();
        }}
        showCloseButton={false}
        aria-describedby={undefined}
      >
        <header>
          <DialogTitle>সেটিংস</DialogTitle>
          <DialogClose aria-label="বন্ধ করুন">
            <X />
          </DialogClose>
        </header>
        {group("theme", "থিম")}
        {group("palette", "কালার থিম")}
        {group("font", "ফন্ট")}
        {group("size", "ফন্টের আকার")}
        <h3>পাঠকের পছন্দ</h3>
        {group("view", "ডিফল্ট ভিউ")}
        {group("region", "ডিফল্ট অঞ্চল")}
        {group("tone", "খবরের ধরন")}
        <small>
          {error
            ? "পছন্দটি শুধু এই সেশনে থাকবে।"
            : "পরিবর্তন এই ব্রাউজারে নিজে থেকেই সংরক্ষিত হয়।"}{" "}
          কিছু খবরের প্রভাব শিরোনামের ভিত্তিতে নির্ধারিত।
        </small>
        <button className="reset-reader" onClick={() => select(defaults)}>
          <RotateCcw />
          ডিফল্টে ফিরুন
        </button>
      </DialogContent>
    </Dialog>
  );
}

export function QuickFilter({
  topics,
  topic,
  impact,
  apply,
  tone,
}: {
  topics: string[];
  topic: string;
  impact: Impact | "all";
  apply: (topic: string, impact: Impact | "all") => void;
  tone: Tone;
}) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState(topic);
  const [value, setValue] = useState(impact);
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        setCategory(topic);
        setValue(impact);
      }}
    >
      <DialogTrigger asChild>
        <Button
          className="filter-control"
          data-filtered={!!topic || impact !== "all"}
          aria-label="ফিল্টার"
        >
          <SlidersHorizontal />
          <span>ফিল্টার</span>
        </Button>
      </DialogTrigger>
      <DialogContent
        className="reader-dialog filter-dialog"
        aria-describedby={undefined}
      >
        <DialogTitle>খবরের ফিল্টার</DialogTitle>
        <h3>বিষয়</h3>
        <div className="topic-options">
          {["", ...topics].map((t) => (
            <button
              key={t}
              aria-pressed={category === t}
              onClick={() => setCategory(t)}
            >
              {t || "সব বিষয়"}
            </button>
          ))}
        </div>
        {tone === "all" ? (
          <>
            <h3>খবরের প্রভাব</h3>
            <ImpactFilter value={value} onChange={setValue} />
          </>
        ) : (
          <p>সেটিংস অনুযায়ী শুধু {label[tone]} খবর দেখানো হচ্ছে।</p>
        )}
        <footer>
          <button
            onClick={() => {
              apply("", "all");
              setOpen(false);
            }}
          >
            <X />
            ফিল্টার মুছুন
          </button>
          <button
            onClick={() => {
              apply(category, value);
              setOpen(false);
            }}
          >
            খবর দেখুন
          </button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
