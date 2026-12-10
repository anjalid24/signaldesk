import { NextResponse } from "next/server";
import { buildPortfolio } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const { forecasts } = (await req.json()) as { forecasts: Record<string, number> };
  return NextResponse.json(buildPortfolio(forecasts ?? {}));
}
