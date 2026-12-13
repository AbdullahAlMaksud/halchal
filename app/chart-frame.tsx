import { useState, type ReactNode } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  DialogClose,
  DialogDescription,
} from "./ui/dialog";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { dayTitle } from "../lib/atlas";
export default function ChartFrame({
  title,
  day,
  children,
  className,
}: {
  title: string;
  day: string;
  children: ReactNode;
  className: string;
}) {
  const [open, setOpen] = useState(false);
  const expand = title + " পূর্ণ পর্দায় দেখুন";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Card className={"chart-frame " + className}>
        <header className="chart-head">
          <h2>{title}</h2>
          <DialogTrigger asChild>
            <Button
              variant="outline"
              size="icon-sm"
              title={expand}
              aria-label={expand}
            >
              <Maximize2 />
            </Button>
          </DialogTrigger>
        </header>
        {!open && children}
      </Card>
      <DialogContent
        fullScreen
        className={"chart-screen " + className}
        showCloseButton={false}
      >
        <header className="chart-head">
          <div>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{dayTitle(day)}</DialogDescription>
          </div>
          <DialogClose asChild>
            <Button
              variant="outline"
              size="icon"
              title="পূর্ণ পর্দা বন্ধ করুন"
              aria-label="পূর্ণ পর্দা বন্ধ করুন"
            >
              <Minimize2 />
            </Button>
          </DialogClose>
        </header>
        <div className="chart-body">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
