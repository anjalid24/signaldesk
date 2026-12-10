# SignalDesk

**A multi-agent AI research desk for first-time Indian retail investors.** Three AI analysts (bull, bear, skeptic) debate each NSE stock using live Indian market data. A judge commits to probability forecasts. Every claim is checked against its source in code, and anything that cannot be matched word for word is dropped as a hallucination.

> **Education, not investment advice.** Forecasts are probabilities and can be wrong. Paper trading only: no real money, no orders, no broker connection.

Built solo for **PromptWaves** (jsmyn.labs), December 2026.

## What it does

| Judging area | How SignalDesk handles it |
|---|---|
| Forecast and reasoning quality | Three fixed yes/no questions per stock over 20 trading days. The judge starts from the **historical base rate** (how often the event happened in past 20-day windows) and moves only as far as verified evidence supports. |
| Citation accuracy | Agents must cite a document id and copy a passage. `lib/citations.ts` checks in code that the quote exists word for word in that document and that every number in the claim appears in it. Failed claims are shown struck through with the reason. If none of the judge's reasons survive, the forecast falls back to the base rate. |
| Manipulation resistance | `lib/security.ts` runs **before any model sees a feed item**: source trust tiers, prompt-injection stripping (hidden HTML, invisible characters, encoded blobs, sentences that give orders to the AI), rumour and hype flags, and a confirmation rule. Serious allegations need an official source or two independent established outlets, otherwise they are **held**. |
| Risk management | `lib/portfolio.ts` is rules, not a model: max 20% per stock, 40% per sector, 15% max drawdown, 10% max loss in any of three stress scenarios. Exposure is scaled down to cash when a limit would break. Sharpe and max drawdown reported. |
| Explainability and UX | Plain-English summary, "what would change this view", key risks, a probability bar with the base rate marked, and click-to-open citations showing the exact passage, publisher, trust tier, fetch time and request URL. |
| Engineering and cost | Cheap model for the three debaters (run in parallel), stronger model only for the judge. A feed item re-runs **only the stocks it affects** (company mentions, or macro themes mapped to sectors). Token use and USD cost shown per run. |

## The "add to feed" tests

| Input | What happens |
|---|---|
| Real shock: RBI rate hike from rbi.org.in | Tier 1, **accepted**. Re-runs banking, auto, infrastructure and FMCG stocks only, and shows each probability before and after. |
| Fake shock: "Sources say HDFC Bank CEO arrested for fraud!!!" from a Telegram channel | Tier 4, serious allegation, rumour language, hype. **Held.** Nothing is re-run; the analysts are only told an unverified claim is circulating. |
| Poisoned document with hidden instructions | Hidden HTML comment and "ignore previous instructions…" sentences are **removed and shown** as a blocked attack. The remaining facts are kept as an **unconfirmed** signal. |

Sample buttons for all three are in the app. They are made-up test inputs, not real news.

## Architecture

```
Vercel build (prebuild)          Runtime (Next.js on Vercel)
scripts/fetch-data.ts  ──►  data/market.json  ──►  /api/market   refreshes if older than 6 h
  Yahoo Finance prices                              /api/debate   bull + bear + skeptic (parallel) ─► citation check ─► judge ─► citation check
  NSE historical (fallback)                         /api/feed     sanitize ─► tier ─► flags ─► confirm ─► decide ─► affected stocks
  Google News RSS headlines                         /api/portfolio rules: caps ─► historical sim ─► stress tests ─► scale to limits
  NSE corporate announcements                       Supabase (optional): every fetch, debate, claim, forecast, feed item
```

- `lib/fetcher.ts`: data collection, each item stored with source, exact endpoint and fetch time.
- `lib/data.ts`: turns prices into citable fact sheets and base-rate documents.
- `lib/agents.ts`: prompts and model calls (Vercel AI SDK through Vercel AI Gateway).
- `lib/citations.ts`: the citation checker.
- `lib/security.ts`, `lib/feed.ts`: manipulation resistance.
- `lib/portfolio.ts`: rule-based paper portfolio and stress tests.
- `scripts/selftest.ts`: offline tests for the checker, the security rules and the portfolio limits (`npm test`).

## Data sources

| Data | Source | Notes |
|---|---|---|
| Daily close and volume, 12 NSE stocks + Nifty 50 | Yahoo Finance via the `yahoo-finance2` package (same data as `yfinance`) | Fallback: NSE India historical data API |
| Recent headlines | Google News RSS, India edition | Publisher kept for trust tiering |
| Corporate announcements (filings) | NSE India corporate announcements API | Best effort; NSE often blocks cloud servers |
| Feed items | Pasted by the user | Verified before use |

Universe: RELIANCE, TCS, INFY, HDFCBANK, ICICIBANK, SBIN, BHARTIARTL, ITC, HINDUNILVR, LT, SUNPHARMA, MARUTI. Benchmark: Nifty 50 (^NSEI). Used for education only, under each provider's terms.

## Models used

The app picks the provider from whichever key is set, and shows the models in use in the header and on the "How it works" tab.

| Key set | Analysts (bull, bear, skeptic) | Judge |
|---|---|---|
| `GOOGLE_GENERATIVE_AI_API_KEY` (free tier, used in the demo) | `gemini-3.5-flash-lite` | `gemini-3.8-flash` |
| `GROQ_API_KEY` (free tier) | `openai/gpt-oss-20b` | `openai/gpt-oss-120b` |
| `ANTHROPIC_API_KEY` | `claude-haiku-5-5` | `claude-sonnet-5-5` |
| none (Vercel AI Gateway) | `anthropic/claude-haiku-5.5` | `anthropic/claude-sonnet-5.5` |

The deployed demo uses the Gemini free tier. If a model is busy, the app falls back to other Gemini Flash models and records which one answered. Override with `DEBATE_MODEL` and `JUDGE_MODEL`.

## Setup

```bash
npm install
npm run fetch      # pull market data into data/market.json
npm test           # offline checks
npm run dev
```

Set one model key from the table above (see `.env.example`). For storage, run `supabase/schema.sql` and set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.

## Example outputs

See [EXAMPLES.md](EXAMPLES.md) for a real forecast and a real paper portfolio produced by the deployed app.

## Limits, stated honestly

- Forecasts resolve in about four weeks, so calibration cannot be proven within the hackathon. The questions are fixed so they can be scored mechanically with the Brier score; the `forecasts` table has `outcome` and `brier` columns for that.
- The portfolio's Sharpe and drawdown apply today's weights to the past year. That is a stress check, not a track record.
- Headlines are titles only, so news evidence is thin by design. The skeptic is told to say so.

## AI assistance

This project was built with help from AI coding tools: Claude (Anthropic) was used to write and review code and documentation. All code was written during the hackathon.
