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
    <details className="operator add-link">
      <summary>সংবাদ লিংক যোগ করুন</summary>
      <form onSubmit={submit}>
        <label>
          মূল সংবাদের লিংক
          <input
            name="url"
            type="url"
            required
            maxLength={2048}
            placeholder="https://"
          />
        </label>
        <label>
          শিরোনাম
          <input name="title" required maxLength={300} />
        </label>
        <label>
          প্রকাশের তারিখ ও সময় (বাংলাদেশ)
          <input name="publishedAt" required type="datetime-local" />
        </label>
        <small>
          নির্বাচিত দিন {dayTitle(day)}। প্রকাশের দিন অনুযায়ী লিংকটি সবার জন্য উন্মুক্ত
          হবে। ঘটনা আলাদাভাবে যাচাই হবে।
        </small>
        <details>
          <summary>অনুমোদিত সংবাদমাধ্যম</summary>
          {publishers.map((p) => p.name).join(" · ")} · জাগো নিউজ · বাংলানিউজ২৪
          · সময় সংবাদ · কালবেলা
        </details>
        <button type="submit" disabled={busy}>
          {busy ? "সংরক্ষণ হচ্ছে…" : "লিংক প্রকাশ করুন"}
        </button>
        <p role="status">{message}</p>
      </form>
    </details>
  );
}
