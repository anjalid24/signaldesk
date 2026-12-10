import { NextResponse } from "next/server";
import { verifyFeedItem, type FeedInput } from "@/lib/feed";
import { saveFeedItem } from "@/lib/store";
import type { Doc } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Verify one pasted item. Earlier items in this session are re-verified too, so they can corroborate it. */
export async function POST(req: Request) {
  const body = (await req.json()) as { item: FeedInput; previous?: FeedInput[] };
  if (!body?.item?.text?.trim()) return NextResponse.json({ error: "Paste some text first." }, { status: 400 });
  const session: Doc[] = [];
  for (const p of (body.previous ?? []).slice(-20)) {
    const v = verifyFeedItem(p, session);
    if (v.doc) session.push(v.doc);
  }
  const verdict = verifyFeedItem(body.item, session);
  await saveFeedItem({ ...verdict, doc: undefined });
  return NextResponse.json(verdict);
}

/** Test hook (requires SELFTEST_KEY): GET /api/feed?text=...&url=...&publisher=...&key=... */
export async function GET(req: Request) {
  const { testAllowed } = await import("@/lib/testkey");
  if (!testAllowed(req)) return NextResponse.json({ error: "Use POST." }, { status: 405 });
  const u = new URL(req.url);
  const item = { text: u.searchParams.get("text") ?? "", source_url: u.searchParams.get("url") ?? "", publisher: u.searchParams.get("publisher") ?? "" };
  return POST(new Request(req.url, { method: "POST", body: JSON.stringify({ item }) }));
}
