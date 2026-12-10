/** Plain number crunching over daily closes. No models involved. */

export const HORIZON = 20; // trading days, about 4 weeks
export const DRAWDOWN_EVENT = 0.07; // "falls more than 7%"

export function pct(a: number, b: number) {
  return b === 0 ? 0 : a / b - 1;
}

export function returns(closes: number[]): number[] {
  const r: number[] = [];
  for (let i = 1; i < closes.length; i++) r.push(closes[i] / closes[i - 1] - 1);
  return r;
}

export function mean(xs: number[]) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

export function stdev(xs: number[]) {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}

export function maxDrawdown(values: number[]): number {
  let peak = -Infinity;
  let mdd = 0;
  for (const v of values) {
    peak = Math.max(peak, v);
    mdd = Math.max(mdd, 1 - v / peak);
  }
  return mdd;
}

export function beta(stock: number[], market: number[]): number {
  const n = Math.min(stock.length, market.length);
  const s = stock.slice(-n);
  const m = market.slice(-n);
  const ms = mean(s);
  const mm = mean(m);
  let cov = 0;
  let varm = 0;
  for (let i = 0; i < n; i++) {
    cov += (s[i] - ms) * (m[i] - mm);
    varm += (m[i] - mm) ** 2;
  }
  return varm === 0 ? 1 : cov / varm;
}

/** Align two [date, close] series on common dates. */
export function align(a: [string, number][], b: [string, number][]): { dates: string[]; a: number[]; b: number[] } {
  const mb = new Map(b);
  const dates: string[] = [];
  const xa: number[] = [];
  const xb: number[] = [];
  for (const [d, v] of a) {
    const w = mb.get(d);
    if (w != null) {
      dates.push(d);
      xa.push(v);
      xb.push(w);
    }
  }
  return { dates, a: xa, b: xb };
}

export interface BaseRates {
  windows: number;
  beats_nifty: number;
  closes_higher: number;
  falls_7pct: number;
}

/** How often each forecast question's event happened over past overlapping 20-day windows. */
export function baseRates(stock: number[], nifty: number[]): BaseRates {
  let w = 0, beat = 0, up = 0, fell = 0;
  for (let i = 0; i + HORIZON < stock.length; i++) {
    const s0 = stock[i];
    const s1 = stock[i + HORIZON];
    const n0 = nifty[i];
    const n1 = nifty[i + HORIZON];
    w++;
    if (pct(s1, s0) > pct(n1, n0)) beat++;
    if (s1 > s0) up++;
    let minP = Infinity;
    for (let j = i + 1; j <= i + HORIZON; j++) minP = Math.min(minP, stock[j]);
    if (minP < s0 * (1 - DRAWDOWN_EVENT)) fell++;
  }
  return { windows: w, beats_nifty: w ? beat / w : 0.5, closes_higher: w ? up / w : 0.5, falls_7pct: w ? fell / w : 0.2 };
}

/** Brier score: mean squared error of probability forecasts. 0 is perfect, 0.25 is a coin flip. */
export function brier(pairs: { p: number; outcome: boolean }[]): number {
  return mean(pairs.map(({ p, outcome }) => (p - (outcome ? 1 : 0)) ** 2));
}

export function fmtPct(x: number, digits = 1) {
  const v = (x * 100).toFixed(digits);
  return `${x >= 0 ? "+" : ""}${v}%`;
}

export function fmtInr(x: number) {
  return "₹" + x.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
