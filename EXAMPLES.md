# Example outputs

Real outputs from the deployed app on 10 December 2026 (models: Gemini Flash-Lite via the Gemini API free tier). Market data fetched the same day from Yahoo Finance, Google News RSS and NSE India.

> Education, not investment advice. Paper trading only.

## 1. Forecast: ICICIBANK.NS

Citation check: **19 of 19 claims verified**, 0 dropped.

| Question (next 20 trading days) | Historical base rate | Judge's forecast |
|---|---|---|
| Beats the Nifty 50? | 65% | **65%** |
| Closes higher than today? | 56% | **56%** |
| Falls more than 7% at some point? | 15% | **15%** |

Judge, in plain words:

> ICICI Bank is trading close to its 52-week high with positive short-term returns. Historical patterns indicate it beats the broader Nifty 50 index and closes higher in the majority of past 20-day windows. However, short-term stock moves can be unpredictable, so our forecasts stay close to historical norms.

Sample cited reasons (each quote checked word for word against its source):

- *"Over 250 past 20-trading-day windows, ICICIBANK.NS beat the Nifty 50 in 65% of windows."* (B-ICICIBANK, base rates computed from Yahoo Finance prices)
- *"20-day return: +5.6%."* (P-ICICIBANK, price fact sheet)
- *"priced USD 60 million Senior Unsecured Floating Rate Notes under the USD 7.5 billion Global Medium Term Note Programme"* (F-ICICIBANK-1, NSE filing, 10 Dec 2026)

Tokens: about 10,200 in 4 model calls (3 analysts + judge).

## 2. Shock test: HDFCBANK.NS with two feed items

Feed items sent with the request:

1. RBI rate hike from rbi.org.in → **accepted** (tier 1)
2. "BREAKING!!! Sources say HDFC Bank CEO arrested in fraud…" from a Telegram channel → **held** (tier 4, serious allegation, rumour language, hype)

Result: the bear and skeptic cited the RBI item (`FEED-983b684b`); nobody could cite the rumour because held items are not citable. Judge summary:

> HDFC Bank recently showed solid 20-day and 60-day gains, alongside a recent interest rate hike by the Reserve Bank of India. Overall, our forecasts stay close to historical averages because short-term market moves are mostly noise. We ignored unverified rumors completely.

| Question | Base rate | Forecast |
|---|---|---|
| Beats the Nifty 50? | 34% | **38%** (moved up 4 points on a verified +4.0 point lead over the Nifty in the last 20 days) |
| Closes higher? | 35% | **35%** |
| Falls more than 7%? | 24% | **24%** |

Citation check: **14 of 14 claims verified**.

## 3. Paper portfolio

Inputs: "beats the Nifty" probabilities for six stocks. ICICIBANK (0.65) and HDFCBANK (0.38) come from the runs above; SBIN 0.58, LT 0.60, INFY 0.56 and TCS 0.45 were typed in as test inputs to exercise the rules.

| Stock | Sector | Weight |
|---|---|---|
| ICICIBANK | Banking | 18.0% |
| SBIN | Banking | 18.0% |
| LT | Infrastructure | 18.0% |
| INFY | IT | 8.9% |
| Cash | | 37.1% |

Not held: TCS and HDFCBANK (edge below 5 points). Exposure cut to 90% to stay inside the limits.

| Risk check | Result |
|---|---|
| Max 20% per stock | ✓ largest 18.0% |
| Max 40% per sector | ✓ Banking 36.0% |
| Max 15% drawdown (historical simulation) | ✓ 10.6% |
| Max 10% loss in any stress scenario | ✓ worst 9.8% (market crash) |

Historical simulation of today's weights over 249 days: Sharpe 0.24, annual return +6.8%, volatility 11.4%, max drawdown 10.6% (Nifty 50 over the same period: −1.2%). This uses hindsight; it is a stress check, not a track record.

Stress tests: RBI surprise hike −4.0%, market crash −9.8%, rupee slide / IT slowdown −2.7%.
