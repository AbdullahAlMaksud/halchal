import { isReader } from "../../../lib/archive-control.js";
import { saveLinks } from "../../../lib/link-store.js";
import { dateInZone } from "../../../lib/edition.js";
import { operatorLink } from "../../../scripts/sources.mjs";
export async function POST(request) {
  if (!(await isReader(request))) return new Response(null, { status: 403 });
  const link = operatorLink(await request.json().catch(() => null));
  if (!link)
    return Response.json(
      {
        message:
          "অনুমোদিত সংবাদমাধ্যমের মূল HTTPS লিংক, শিরোনাম ও প্রকাশের সময় দিন।",
      },
      { status: 400 },
    );
  const day = dateInZone(link.publishedAt);
  try {
    const added = await saveLinks(day, [link]);
    return Response.json({ day, added }, { status: added ? 201 : 200 });
  } catch {
    return Response.json(
      { message: "সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।" },
      { status: 503 },
    );
  }
}
