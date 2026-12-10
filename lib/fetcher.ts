import YahooFinance from "yahoo-finance2";
import { BENCHMARK, UNIVERSE } from "./universe";
import type { FilingItem, NewsItem, PriceSeries, Snapshot } from "./types";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

function tag(xml: string, name: string): string {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1]) : "";
}

/** Daily closes and volumes for the last year, from Yahoo Finance (the same data yfinance uses). */
async function fetchPrices(yf: InstanceType<typeof YahooFinance>, ticker: string): Promise<PriceSeries> {
  const period1 = new Date(Date.now() - 400 * 86400_000);
  const res = await yf.chart(ticker, { period1, interval: "1d" });
  const rows: [string, number, number][] = [];
  for (const q of res.quotes) {
    if (q.close == null) continue;
    rows.push([new Date(q.date).toISOString().slice(0, 10), Math.round(q.close * 100) / 100, q.volume ?? 0]);
  }
  // Drop today's row while the NSE session is still open (before 15:30 IST): it is not a close yet.
  const ist = new Date(Date.now() + 5.5 * 3600_000);
  const todayIst = ist.toISOString().slice(0, 10);
  const minutes = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  if (rows.length && rows[rows.length - 1][0] === todayIst && minutes < 15 * 60 + 35) rows.pop();
  if (rows.length < 30) throw new Error(`only ${rows.length} rows`);
  return {
    ticker,
    source: "Yahoo Finance (yahoo-finance2)",
    endpoint: `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&period1=${Math.floor(period1.getTime() / 1000)}`,
    fetched_at: new Date().toISOString(),
    rows,
  };
}

/** Fallback: NSE's own historical endpoint (often blocks cloud servers, so it is second). */
async function fetchPricesNse(symbol: string): Promise<PriceSeries> {
  const fmt = (d: Date) =>
    `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
  const to = new Date();
  const from = new Date(Date.now() - 360 * 86400_000);
  const endpoint = `https://www.nseindia.com/api/historical/cm/equity?symbol=${encodeURIComponent(symbol)}&series=[%22EQ%22]&from=${fmt(from)}&to=${fmt(to)}`;
  const home = await fetch("https://www.nseindia.com/", { headers: { "User-Agent": UA } });
  const cookie = home.headers.get("set-cookie") ?? "";
  const r = await fetch(endpoint, { headers: { "User-Agent": UA, Accept: "application/json", Referer: "https://www.nseindia.com/", Cookie: cookie } });
  const j = (await r.json()) as { data?: { CH_TIMESTAMP: string; CH_CLOSING_PRICE: number; CH_TOT_TRADED_QTY: number }[] };
  const rows: [string, number, number][] = (j.data ?? [])
    .map((d) => [d.CH_TIMESTAMP, d.CH_CLOSING_PRICE, d.CH_TOT_TRADED_QTY] as [string, number, number])
    .sort((a, b) => a[0].localeCompare(b[0]));
  if (rows.length < 30) throw new Error(`NSE returned ${rows.length} rows`);
  return { ticker: `${symbol}.NS`, source: "NSE India historical data", endpoint, fetched_at: new Date().toISOString(), rows };
}

/** Recent headlines per company from Google News RSS (India edition). */
async function fetchNews(name: string): Promise<{ endpoint: string; items: NewsItem[] }> {
  const q = encodeURIComponent(`"${name}" share when:21d`);
  const endpoint = `https://news.google.com/rss/search?q=${q}&hl=en-IN&gl=IN&ceid=IN:en`;
  const r = await fetch(endpoint, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const xml = await r.text();
  const items: NewsItem[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const it = m[1];
    const src = it.match(/<source url="([^"]*)">([\s\S]*?)<\/source>/);
    const publisher = src ? decode(src[2]) : "unknown";
    let title = tag(it, "title");
    // Google appends " - Publisher" to titles; keep the headline itself.
    if (publisher && title.endsWith(` - ${publisher}`)) title = title.slice(0, -(publisher.length + 3));
    items.push({ title, publisher, publisher_url: src ? src[1] : "", link: tag(it, "link"), published: tag(it, "pubDate") });
    if (items.length >= 6) break;
  }
  return { endpoint, items };
}

/** Corporate announcements (exchange filings) from NSE. Best effort: NSE often blocks cloud servers. */
async function fetchFilings(symbol: string, cookie: string): Promise<{ endpoint: string; items: FilingItem[] }> {
  const endpoint = `https://www.nseindia.com/api/corporate-announcements?index=equities&symbol=${encodeURIComponent(symbol)}`;
  const r = await fetch(endpoint, { headers: { "User-Agent": UA, Accept: "application/json", Referer: "https://www.nseindia.com/", Cookie: cookie } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const data = (await r.json()) as { desc?: string; attchmntText?: string; an_dt?: string; sort_date?: string; attchmntFile?: string }[];
  const items = (Array.isArray(data) ? data : []).slice(0, 5).map((a) => ({
    subject: decode(a.desc ?? ""),
    text: decode(a.attchmntText ?? "").slice(0, 600),
    date: a.an_dt ?? a.sort_date ?? "",
    link: a.attchmntFile ?? "",
  }));
  return { endpoint, items };
}

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: n }, async () => { while (queue.length) await fn(queue.shift()!); }));
}

/** Fetch everything. Keeps whatever succeeds; a previous snapshot fills any gaps. */
export async function fetchSnapshot(previous?: Snapshot | null, log: (s: string) => void = () => {}): Promise<Snapshot> {
  const yf = new YahooFinance({ suppressNotices: ["yahooSurvey", "ripHistorical"] } as never);
  const snap: Snapshot = { fetched_at: new Date().toISOString(), prices: {}, news: {}, filings: {}, errors: [] };

  const tickers = [...UNIVERSE.map((s) => s.ticker), BENCHMARK.ticker];
  await pool(tickers, 4, async (t) => {
    try {
      snap.prices[t] = await fetchPrices(yf, t);
      log(`price ${t}: ${snap.prices[t].rows.length} rows (Yahoo)`);
    } catch (e) {
      const sym = t.replace(/\.NS$/, "");
      try {
        if (t.startsWith("^")) throw e;
        snap.prices[t] = await fetchPricesNse(sym);
        log(`price ${t}: ${snap.prices[t].rows.length} rows (NSE fallback)`);
      } catch (e2) {
        snap.errors.push(`price ${t}: ${(e as Error).message}; NSE: ${(e2 as Error).message}`);
        if (previous?.prices[t]) snap.prices[t] = previous.prices[t];
      }
    }
  });

  await pool(UNIVERSE, 4, async (s) => {
    try {
      const { endpoint, items } = await fetchNews(s.name);
      snap.news[s.symbol] = { source: "Google News RSS (India)", endpoint, fetched_at: new Date().toISOString(), items };
      log(`news ${s.symbol}: ${items.length}`);
    } catch (e) {
      snap.errors.push(`news ${s.symbol}: ${(e as Error).message}`);
      if (previous?.news[s.symbol]) snap.news[s.symbol] = previous.news[s.symbol];
    }
  });

  let cookie = "";
  try {
    const home = await fetch("https://www.nseindia.com/", { headers: { "User-Agent": UA } });
    cookie = home.headers.get("set-cookie") ?? "";
  } catch {}
  await pool(UNIVERSE, 2, async (s) => {
    try {
      const { endpoint, items } = await fetchFilings(s.symbol, cookie);
      snap.filings[s.symbol] = { source: "NSE India corporate announcements", endpoint, fetched_at: new Date().toISOString(), items };
      log(`filings ${s.symbol}: ${items.length}`);
    } catch (e) {
      snap.errors.push(`filings ${s.symbol}: ${(e as Error).message}`);
      if (previous?.filings[s.symbol]) snap.filings[s.symbol] = previous.filings[s.symbol];
    }
  });

  return snap;
}
