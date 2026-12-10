# NOTES

## Decisions
- Data is fetched on Vercel's build machine (`prebuild`) and again at runtime when older than 6 hours. The build never fails because a data source is down.
- Models go through Vercel AI Gateway (no API key needed on Vercel).
- Supabase is optional; without it the app runs from the bundled cache and the browser keeps results.
- Feed verification is pure code so a poisoned document cannot argue its way past it.
- Filings ("NSE corporate announcements") are best effort. If NSE blocks the server, the app says so and cites only prices and news.

## To check
- Build log: confirm prices fetched for all 13 tickers (look for "price ... rows").
- Run one debate and confirm most claims verify.
