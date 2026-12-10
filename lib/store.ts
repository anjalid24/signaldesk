/**
 * Optional Supabase persistence. When SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set, every market-data
 * fetch, debate, claim, forecast and feed item is stored (schema: supabase/schema.sql). Without them the app
 * runs from the bundled cache and keeps results in the browser.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { DebateResult, Snapshot } from "./types";

let client: SupabaseClient | null | undefined;

function db(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  client = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  return client;
}

export const storeEnabled = () => db() !== null;

async function safe(label: string, fn: (c: SupabaseClient) => PromiseLike<{ error: unknown }>) {
  const c = db();
  if (!c) return;
  try {
    const { error } = await fn(c);
    if (error) console.error(`supabase ${label}:`, error);
  } catch (e) {
    console.error(`supabase ${label}:`, e);
  }
}

export async function saveSnapshot(s: Snapshot) {
  const rows = [
    ...Object.values(s.prices).map((p) => ({ kind: "price", key: p.ticker, source: p.source, endpoint: p.endpoint, fetched_at: p.fetched_at, payload: p })),
    ...Object.entries(s.news).map(([k, n]) => ({ kind: "news", key: k, source: n.source, endpoint: n.endpoint, fetched_at: n.fetched_at, payload: n })),
    ...Object.entries(s.filings).map(([k, f]) => ({ kind: "filing", key: k, source: f.source, endpoint: f.endpoint, fetched_at: f.fetched_at, payload: f })),
  ];
  if (rows.length) await safe("market_fetches", (c) => c.from("market_fetches").insert(rows));
}

export async function saveDebate(r: DebateResult) {
  const c = db();
  if (!c) return;
  try {
    const { data, error } = await c
      .from("debates")
      .insert({ symbol: r.symbol, created_at: r.created_at, plain_summary: r.plain_summary, payload: r })
      .select("id")
      .single();
    if (error || !data) return console.error("supabase debates:", error);
    const id = data.id as string;
    const claims = r.agents.flatMap((a) => a.claims.map((cl) => ({ debate_id: id, role: a.role, ...cl })));
    if (claims.length) await safe("claims", (x) => x.from("claims").insert(claims));
    const fc = r.forecasts.map((f) => ({
      debate_id: id,
      symbol: r.symbol,
      question_id: f.id,
      question: f.question,
      probability: f.probability,
      base_rate: f.base_rate,
      created_at: r.created_at,
    }));
    await safe("forecasts", (x) => x.from("forecasts").insert(fc));
  } catch (e) {
    console.error("supabase saveDebate:", e);
  }
}

export async function saveFeedItem(item: Record<string, unknown>) {
  await safe("feed_items", (c) => c.from("feed_items").insert({ payload: item, status: item.status, created_at: new Date().toISOString() }));
}
