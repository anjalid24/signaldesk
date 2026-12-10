import bundled from "@/data/market.json";
import { fetchSnapshot } from "./fetcher";
import { tierFor } from "./security";
import { align, baseRates, beta, fmtInr, fmtPct, HORIZON, pct, returns, stdev, type BaseRates } from "./stats";
import { saveSnapshot } from "./store";
import type { Doc, Snapshot } from "./types";
import { BENCHMARK, UNIVERSE, findStock, type Stock } from "./universe";

let live: Snapshot | null = null;
let refreshing: Promise<void> | null = null;
let lastAttempt = 0;
const STALE_MS = 6 * 3600_000;

/** Used by scripts/selftest.ts only. */
export function setSnapshotForTest(s: Snapshot) {
  live = s;
}

export function getSnapshot(): Snapshot {
  return live ?? (bundled as unknown as Snapshot);
}

/** Refresh market data at runtime when the bundled cache is old. Never blocks for long. */
export async function refreshIfStale(force = false): Promise<void> {
  const snap = getSnapshot();
  const age = Date.now() - new Date(snap.fetched_at).getTime();
  if (!force && age < STALE_MS) return;
  if (Date.now() - lastAttempt < 10 * 60_000 && !force) return;
  lastAttempt = Date.now();
  refreshing ??= (async () => {
    try {
      const next = await fetchSnapshot(snap);
      if (Object.keys(next.prices).length) {
        live = next;
        await saveSnapshot(next);
      }
    } catch (e) {
      console.error("refresh failed", e);
    } finally {
      refreshing = null;
    }
  })();
  await Promise.race([refreshing, new Promise((r) => setTimeout(r, 20_000))]);
}

export interface StockStats {
  symbol: string;
  name: string;
  sector: string;
  ticker: string;
  available: boolean;
  last_close?: number;
  last_date?: string;
  r5?: number;
  r20?: number;
  r60?: number;
  nifty_r20?: number;
  rel20?: number;
  vol60?: number;
  beta?: number;
  high52?: number;
  low52?: number;
  below_high?: number;
  avg_vol20?: number;
  vol_ratio?: number;
  base?: BaseRates;
  spark?: number[];
  price_source?: string;
  price_endpoint?: string;
  price_fetched_at?: string;
}

function series(snap: Snapshot, ticker: string): [string, number][] {
  return (snap.prices[ticker]?.rows ?? []).map(([d, c]) => [d, c] as [string, number]);
}

export function stockStats(stock: Stock, snap = getSnapshot()): StockStats {
  const ps = snap.prices[stock.ticker];
  const nifty = series(snap, BENCHMARK.ticker);
  const base: StockStats = { symbol: stock.symbol, name: stock.name, sector: stock.sector, ticker: stock.ticker, available: false };
  if (!ps || ps.rows.length < 70 || nifty.length < 70) return base;
  const al = align(series(snap, stock.ticker), nifty);
  const c = al.a;
  const n = al.b;
  const L = c.length - 1;
  const year = ps.rows.slice(-250);
  const vols = ps.rows.map((r) => r[2]);
  const avg20 = vols.slice(-21, -1).reduce((a, b) => a + b, 0) / 20;
  return {
    ...base,
    available: true,
    last_close: c[L],
    last_date: al.dates[L],
    r5: pct(c[L], c[L - 5]),
    r20: pct(c[L], c[L - 20]),
    r60: pct(c[L], c[L - 60]),
    nifty_r20: pct(n[L], n[L - 20]),
    rel20: pct(c[L], c[L - 20]) - pct(n[L], n[L - 20]),
    vol60: stdev(returns(c.slice(-61))) * Math.sqrt(252),
    beta: beta(returns(c.slice(-121)), returns(n.slice(-121))),
    high52: Math.max(...year.map((r) => r[1])),
    low52: Math.min(...year.map((r) => r[1])),
    below_high: 1 - c[L] / Math.max(...year.map((r) => r[1])),
    avg_vol20: avg20,
    vol_ratio: avg20 ? vols[vols.length - 1] / avg20 : 1,
    base: baseRates(c, n),
    spark: c.slice(-60),
    price_source: ps.source,
    price_endpoint: ps.endpoint,
    price_fetched_at: ps.fetched_at,
  };
}

export function allStats(): StockStats[] {
  const snap = getSnapshot();
  return UNIVERSE.map((s) => stockStats(s, snap));
}

/** Turn raw data into citable documents. Agents may only cite these, and must quote them exactly. */
export function docsFor(symbol: string): Doc[] {
  const stock = findStock(symbol);
  if (!stock) return [];
  const snap = getSnapshot();
  const st = stockStats(stock, snap);
  const docs: Doc[] = [];
  if (st.available) {
    const m = (x: number) => (x / 1e6).toFixed(1) + "M";
    docs.push({
      id: `P-${stock.symbol}`,
      kind: "price",
      symbol: stock.symbol,
      tier: 1,
      publisher: st.price_source!,
      title: `${stock.ticker} price and volume fact sheet`,
      text: [
        `${stock.ticker} last close was ${fmtInr(st.last_close!)} on ${st.last_date}.`,
        `5-day return: ${fmtPct(st.r5!)}.`,
        `20-day return: ${fmtPct(st.r20!)}.`,
        `60-day return: ${fmtPct(st.r60!)}.`,
        `Nifty 50 20-day return: ${fmtPct(st.nifty_r20!)}.`,
        `20-day return relative to the Nifty 50: ${fmtPct(st.rel20!)} (percentage points).`,
        `Annualised volatility over 60 days: ${(st.vol60! * 100).toFixed(1)}%.`,
        `Beta to the Nifty 50 over 120 days: ${st.beta!.toFixed(2)}.`,
        `52-week range: ${fmtInr(st.low52!)} to ${fmtInr(st.high52!)}.`,
        `Last close is ${(st.below_high! * 100).toFixed(1)}% below the 52-week high.`,
        `Average daily volume over 20 days: ${m(st.avg_vol20!)} shares.`,
        `Latest volume was ${st.vol_ratio!.toFixed(2)}x the 20-day average.`,
      ].join(" "),
      url: `https://finance.yahoo.com/quote/${stock.ticker}/history`,
      source: st.price_source!,
      endpoint: st.price_endpoint!,
      fetched_at: st.price_fetched_at!,
    });
    const b = st.base!;
    docs.push({
      id: `B-${stock.symbol}`,
      kind: "baserate",
      symbol: stock.symbol,
      tier: 1,
      publisher: "SignalDesk calculation on exchange price history",
      title: `${stock.ticker} historical base rates (${b.windows} overlapping ${HORIZON}-day windows)`,
      text: [
        `Over ${b.windows} past ${HORIZON}-trading-day windows, ${stock.ticker} beat the Nifty 50 in ${(b.beats_nifty * 100).toFixed(0)}% of windows.`,
        `It closed higher after ${HORIZON} trading days in ${(b.closes_higher * 100).toFixed(0)}% of windows.`,
        `It fell more than 7% below its starting close at some point within ${HORIZON} trading days in ${(b.falls_7pct * 100).toFixed(0)}% of windows.`,
      ].join(" "),
      url: `https://finance.yahoo.com/quote/${stock.ticker}/history`,
      source: "Computed from " + st.price_source,
      endpoint: st.price_endpoint!,
      fetched_at: st.price_fetched_at!,
    });
  }
  const news = snap.news[stock.symbol];
  news?.items.forEach((it, i) => {
    docs.push({
      id: `N-${stock.symbol}-${i + 1}`,
      kind: "news",
      symbol: stock.symbol,
      tier: tierFor(it.publisher, it.publisher_url),
      publisher: it.publisher,
      title: it.title,
      text: it.title,
      url: it.link,
      source: news.source,
      endpoint: news.endpoint,
      fetched_at: news.fetched_at,
      published: it.published,
    });
  });
  const filings = snap.filings[stock.symbol];
  filings?.items.forEach((f, i) => {
    docs.push({
      id: `F-${stock.symbol}-${i + 1}`,
      kind: "filing",
      symbol: stock.symbol,
      tier: 1,
      publisher: "NSE India",
      title: f.subject,
      text: `${f.subject}. ${f.text}`.trim(),
      url: f.link || "https://www.nseindia.com/companies-listing/corporate-filings-announcements",
      source: filings.source,
      endpoint: filings.endpoint,
      fetched_at: filings.fetched_at,
      published: f.date,
    });
  });
  return docs;
}

/** All stored news and filings, for cross-source confirmation of new feed items. */
export function allStoredDocs(): Doc[] {
  return UNIVERSE.flatMap((s) => docsFor(s.symbol)).filter((d) => d.kind === "news" || d.kind === "filing");
}
