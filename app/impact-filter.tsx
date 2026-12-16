import { ToggleGroup, ToggleGroupItem } from "./ui/toggle-group";
import { Badge } from "./ui/badge";
import { label, type Impact } from "../lib/atlas";
const colors = {
  positive: "var(--ink)",
  negative: "var(--rose)",
  mixed: "var(--muted)",
  unknown: "#aaa",
};
const impacts = Object.keys(label) as Impact[];
export function ImpactFilter({
  value,
  onChange,
}: {
  value: Impact | "all";
  onChange: (value: Impact | "all") => void;
}) {
  return (
    <ToggleGroup
      type="single"
      className="chips"
      spacing={1}
      value={value}
      onValueChange={(key) => onChange((key || "all") as Impact | "all")}
      aria-label="প্রভাব অনুযায়ী বাছাই"
    >
      <ToggleGroupItem value="all">সব</ToggleGroupItem>
      {impacts.map((k) => (
        <ToggleGroupItem value={k} key={k}>
          <i style={{ background: colors[k] }} />
          {label[k]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
export function ImpactBadge({
  impact = "unknown",
  basis,
}: {
  impact?: Impact;
  basis?: string;
}) {
  const reason =
    basis === "article"
      ? "প্রতিবেদনের তথ্য অনুযায়ী প্রাথমিক মূল্যায়ন"
      : basis === "headline"
        ? "শিরোনামভিত্তিক প্রাথমিক মূল্যায়ন"
        : basis === "event"
          ? "সংশ্লিষ্ট ঘটনার প্রভাব"
          : "প্রভাব নিশ্চিত নয়";
  return (
    <Badge
      variant="outline"
      title={reason}
      className="impact-badge"
      data-impact={impact}
    >
      <i style={{ background: colors[impact] }} />
      {label[impact]}
    </Badge>
  );
}
