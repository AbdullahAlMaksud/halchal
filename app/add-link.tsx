import { Label } from "./ui/label";
import { Input } from "./ui/input";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "./ui/collapsible";
import { Button } from "./ui/button";
import { useState } from "react";
import { dayTitle } from "../lib/atlas";
import publishers from "../lib/publishers.json";
export default function AddLink({
  day,
  token,
  saved,
}: {
  day: string;
  token: string;
  saved: (day: string) => void;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/links", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      if (res.status === 403) throw Error("প্রকাশের অনুমতি নেই।");
      const result = await res.json();
      if (!res.ok) throw Error(result.message);
      setMessage(
        (result.added ? "লিংক যোগ হয়েছে" : "লিংকটি আগে থেকেই আছে") +
          " · " +
          dayTitle(result.day),
      );
      form.reset();
      saved(result.day);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "সংরক্ষণ করা যায়নি।");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Collapsible className="operator add-link">
      <CollapsibleTrigger>সংবাদ লিংক যোগ করুন</CollapsibleTrigger>
      <CollapsibleContent>
        <form onSubmit={submit}>
          <Label>
            মূল সংবাদের লিংক
            <Input
              name="url"
              type="url"
              required
              maxLength={2048}
              placeholder="https://"
            />
          </Label>
          <Label>
            শিরোনাম
            <Input name="title" required maxLength={300} />
          </Label>
          <Label>
            প্রকাশের তারিখ ও সময় (বাংলাদেশ)
            <Input name="publishedAt" required type="datetime-local" />
          </Label>
          <small>
            নির্বাচিত দিন {dayTitle(day)}। প্রকাশের দিন অনুযায়ী লিংকটি সবার জন্য
            উন্মুক্ত হবে। ঘটনা আলাদাভাবে যাচাই হবে।
          </small>
          <Collapsible>
            <CollapsibleTrigger>অনুমোদিত সংবাদমাধ্যম</CollapsibleTrigger>
            <CollapsibleContent>
              {publishers.map((p) => p.name).join(" · ")} · জাগো নিউজ ·
              বাংলানিউজ২৪ · সময় সংবাদ · কালবেলা
            </CollapsibleContent>
          </Collapsible>
          <Button type="submit" disabled={busy}>
            {busy ? "সংরক্ষণ হচ্ছে…" : "লিংক প্রকাশ করুন"}
          </Button>
          <p role="status">{message}</p>
        </form>
      </CollapsibleContent>
    </Collapsible>
  );
}
