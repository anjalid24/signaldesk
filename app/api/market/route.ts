import { NextResponse } from "next/server";
import { allStats, getSnapshot, refreshIfStale } from "@/lib/data";
import { storeEnabled } from "@/lib/store";
import { providerInfo } from "@/lib/agents";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const force = new URL(req.url).searchParams.get("refresh") === "1";
  await refreshIfStale(force);
  const snap = getSnapshot();
  return NextResponse.json({
    fetched_at: snap.fetched_at,
    errors: snap.errors,
    stocks: allStats(),
    sources: {
      prices: Object.values(snap.prices)[0]?.source ?? null,
      news: Object.values(snap.news)[0]?.source ?? null,
      filings: Object.keys(snap.filings).length ? "NSE India corporate announcements" : null,
    },
    storage: storeEnabled() ? "supabase" : "bundled cache",
    models: providerInfo(),
  });
}
