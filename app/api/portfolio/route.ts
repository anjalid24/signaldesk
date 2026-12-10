import { NextResponse } from "next/server";
import { buildPortfolio } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const { forecasts } = (await req.json()) as { forecasts: Record<string, number> };
  return NextResponse.json(buildPortfolio(forecasts ?? {}));
}

/** Test hook (requires SELFTEST_KEY): GET /api/portfolio?forecasts={"ICICIBANK":0.65}&key=... */
export async function GET(req: Request) {
  const { testAllowed } = await import("@/lib/testkey");
  if (!testAllowed(req)) return NextResponse.json({ error: "Use POST." }, { status: 405 });
  return NextResponse.json(buildPortfolio(JSON.parse(new URL(req.url).searchParams.get("forecasts") ?? "{}")));
}
