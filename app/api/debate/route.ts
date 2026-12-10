import { NextResponse } from "next/server";
import { runDebate } from "@/lib/agents";
import { affected, verifyFeedItem, type FeedInput } from "@/lib/feed";
import { saveDebate } from "@/lib/store";
import type { Doc } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request) {
  const { symbol, feed = [] } = (await req.json()) as { symbol: string; feed?: FeedInput[] };
  const sym = String(symbol || "").toUpperCase();

  // Feed items are re-verified on the server every time; the browser's word is never trusted.
  const session: Doc[] = [];
  const relevant: Doc[] = [];
  const held: string[] = [];
  for (const f of feed.slice(-20)) {
    const v = verifyFeedItem(f, session);
    if (v.doc) {
      session.push(v.doc);
      if (v.affected_symbols.includes(sym)) relevant.push(v.doc);
    } else if (v.status === "held" && v.clean_text && affected(v.clean_text).symbols.includes(sym)) {
      held.push(`"${v.clean_text.slice(0, 200)}" (source: ${v.publisher}; ${v.reason})`);
    }
  }

  try {
    const result = await runDebate(sym, relevant, held);
    await saveDebate(result);
    return NextResponse.json(result);
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** Test hook (requires SELFTEST_KEY): GET /api/debate?symbol=TCS&key=... */
export async function GET(req: Request) {
  const { testAllowed } = await import("@/lib/testkey");
  if (!testAllowed(req)) return NextResponse.json({ error: "Use POST." }, { status: 405 });
  const u = new URL(req.url);
  const feed = u.searchParams.get("feed");
  return POST(new Request(req.url, { method: "POST", body: JSON.stringify({ symbol: u.searchParams.get("symbol"), feed: feed ? JSON.parse(feed) : [] }) }));
}
