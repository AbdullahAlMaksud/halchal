import { useEffect, useRef, useState } from "react";
import { Popover } from "radix-ui";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { dayTitle, dhakaDay } from "@/lib/atlas";
import { Button } from "./ui/button";
import { Calendar } from "./ui/calendar";

export function DatePicker({
  day,
  onSelect,
  onMove,
}: {
  day: string;
  onSelect: (day: string) => void;
  onMove: (offset: number) => void;
}) {
  const weekday =
    day &&
    new Date(day + "T12:00:00+06:00").toLocaleDateString("bn-BD", {
      weekday: "long",
      timeZone: "Asia/Dhaka",
    });
  const [mode, setMode] = useState<"hover" | "pinned" | null>(null);
  const preview = useRef(false);
  const delay = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancel = () => clearTimeout(delay.current);
  useEffect(() => cancel, []);
  function close() {
    cancel();
    setMode(null);
  }
  function leave() {
    cancel();
    delay.current = setTimeout(
      () => setMode((old) => (old === "hover" ? null : old)),
      220,
    );
  }
  function select(date: string) {
    close();
    onSelect(date);
  }
  return (
    <Popover.Root
      open={!!mode}
      onOpenChange={(open) => {
        cancel();
        if (open) preview.current = false;
        setMode(open ? "pinned" : null);
      }}
    >
      <Popover.Trigger asChild>
        <Button
          className="pick-date"
          disabled={!day}
          aria-label={
            "তারিখ নির্বাচন, " + (day ? weekday + ", " + dayTitle(day) : "")
          }
          onPointerEnter={(event) => {
            cancel();
            if (event.pointerType === "mouse" && day && !mode)
              delay.current = setTimeout(() => {
                preview.current = true;
                setMode("hover");
              }, 180);
          }}
          onPointerLeave={leave}
          onClick={(event) => {
            cancel();
            preview.current = false;
            if (mode === "hover") {
              event.preventDefault();
              setMode("pinned");
            }
          }}
        >
          <span className="weekday">{weekday}</span>
          <time dateTime={day}>{day && dayTitle(day)}</time>
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="picker calendar-block"
          aria-label="তারিখ বাছুন"
          sideOffset={4}
          collisionPadding={8}
          onOpenAutoFocus={(event) => {
            if (mode === "hover") event.preventDefault();
          }}
          onCloseAutoFocus={(event) => {
            if (preview.current) event.preventDefault();
          }}
          onPointerEnter={cancel}
          onPointerLeave={leave}
          onPointerDownCapture={() => setMode("pinned")}
          onFocusCapture={() => {
            preview.current = false;
            setMode("pinned");
          }}
        >
          <header>
            <h2>তারিখ বাছুন</h2>
            <Button onClick={close} aria-label="ক্যালেন্ডার বন্ধ করুন">
              <X />
            </Button>
          </header>
          <Calendar key={day} day={day} onSelect={select} />
          <div className="calendar-actions">
            <Button
              onClick={() => onMove(-1)}
              aria-label="আগের দিন"
              title="আগের দিন"
            >
              <ChevronLeft />
            </Button>
            <Button
              className="calendar-today"
              onClick={() => select(dhakaDay())}
            >
              আজ
            </Button>
            <Button
              disabled={day >= dhakaDay()}
              onClick={() => onMove(1)}
              aria-label="পরের দিন"
              title="পরের দিন"
            >
              <ChevronRight />
            </Button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
