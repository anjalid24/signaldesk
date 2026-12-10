/**
 * Runs before every build (npm run prebuild) on Vercel's build machine.
 * Pulls prices, news and filings and writes data/market.json, which the app ships with as its cache.
 * Never fails the build: if a source is down, the app shows what it has and says what is missing.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fetchSnapshot } from "../lib/fetcher";
import type { Snapshot } from "../lib/types";

const path = "data/market.json";

async function main() {
  mkdirSync("data", { recursive: true });
  let previous: Snapshot | null = null;
  if (existsSync(path)) {
    try { previous = JSON.parse(readFileSync(path, "utf8")); } catch {}
  }
  const snap = await fetchSnapshot(previous, (s) => console.log(s));
  writeFileSync(path, JSON.stringify(snap));
  console.log(`wrote ${path}: ${Object.keys(snap.prices).length} price series, ${Object.keys(snap.news).length} news sets, ${Object.keys(snap.filings).length} filing sets`);
  if (snap.errors.length) console.log("errors:\n  " + snap.errors.join("\n  "));
}

main().catch((e) => {
  console.error("fetch-data failed, building with an empty cache:", e);
  if (!existsSync(path)) writeFileSync(path, JSON.stringify({ fetched_at: new Date(0).toISOString(), prices: {}, news: {}, filings: {}, errors: [String(e)] }));
});
