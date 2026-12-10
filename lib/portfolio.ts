/**
 * Paper portfolio built by fixed rules from the judge's forecasts. No model decides the weights.
 * Paper trades only: nothing here connects to a broker.
 */
import { getSnapshot } from "./data";
import { align, maxDrawdown, mean, returns, stdev, beta } from "./stats";
import { BENCHMARK, UNIVERSE, type Sector } from "./universe";

export const LIMITS = {
  maxPerStock: 0.2,
  maxPerSector: 0.4,
  minEdge: 0.05, // P(beat Nifty) must be at least 55%
  maxDrawdown: 0.15, // historical simulation of today's weights
  maxStressLoss: 0.1, // worst stress scenario
  riskFree: 0.065, // approx. Indian 1-year T-bill yield, annual (assumption)
};

export const SCENARIOS: { name: string; description: string; shocks: (s: { sector: Sector; beta: number }) => number }[] = [
  {
    name: "Surprise RBI rate hike (+50 bps)",
    description: "Rate-sensitive sectors fall most: banks, autos, infrastructure.",
    shocks: ({ sector }) => ({ Banking: -0.07, Auto: -0.08, Infrastructure: -0.07, FMCG: -0.03, IT: -0.02, Pharma: -0.02, Telecom: -0.04, Energy: -0.04 })[sector],
  },
  {
    name: "Market crash (Nifty -15%)",
    description: "Each stock falls by its beta times 15%.",
    shocks: ({ beta }) => -0.15 * Math.max(0.3, beta),
  },
  {
    name: "Rupee slide and global IT slowdown",
    description: "IT and pharma exporters hit by US demand worries, importers squeezed.",
    shocks: ({ sector }) => ({ IT: -0.12, Pharma: -0.06, Energy: -0.05, Auto: -0.04, Banking: -0.03, FMCG: -0.02, Infrastructure: -0.03, Telecom: -0.02 })[sector],
  },
];

export interface Position {
  symbol: string;
  sector: Sector;
  p_beat: number;
  vol: number;
  weight: number;
  note: string;
}

export interface PortfolioResult {
  positions: Position[];
  cash: number;
  exposure_scale: number;
  sector_weights: Record<string, number>;
  metrics: { sharpe: number; annual_return: number; annual_vol: number; max_drawdown: number; days: number; nifty_return: number };
  stress: { name: string; description: string; loss: number }[];
  checks: { rule: string; passed: boolean; detail: string }[];
  notes: string[];
}

export function buildPortfolio(forecasts: Record<string, number>): PortfolioResult {
  const snap = getSnapshot();
  const nifty = (snap.prices[BENCHMARK.ticker]?.rows ?? []).map(([d, c]) => [d, c] as [string, number]);
  const notes: string[] = [];

  // 1. Candidates: stocks the judge thinks are more likely than not to beat the Nifty, with a margin.
  const cand = UNIVERSE.map((s) => {
    const rows = (snap.prices[s.ticker]?.rows ?? []).map(([d, c]) => [d, c] as [string, number]);
    const al = align(rows, nifty);
    const r = returns(al.a.slice(-121));
    const rn = returns(al.b.slice(-121));
    return { s, p: forecasts[s.symbol], vol: stdev(r) * Math.sqrt(252) || 0.3, beta: r.length > 20 ? beta(r, rn) : 1, al };
  }).filter((c) => c.p != null && c.al.a.length > 60);

  const chosen = cand.filter((c) => c.p - 0.5 >= LIMITS.minEdge);
  const skipped = cand.filter((c) => c.p - 0.5 < LIMITS.minEdge);
  if (skipped.length) notes.push(`Not held (forecast edge below 5 points): ${skipped.map((c) => c.s.symbol).join(", ")}.`);

  // 2. Raw weights: edge divided by volatility (more confident, calmer stocks get more).
  let w = new Map(chosen.map((c) => [c.s.symbol, (c.p - 0.5) / c.vol]));
  const total = [...w.values()].reduce((a, b) => a + b, 0);
  w = new Map([...w].map(([k, v]) => [k, total ? v / total : 0]));

  // 3. Caps: 20% per stock, 40% per sector. Excess goes to cash (never re-levered).
  for (const [k, v] of w) w.set(k, Math.min(v, LIMITS.maxPerStock));
  const sectorOf = (sym: string) => UNIVERSE.find((u) => u.symbol === sym)!.sector;
  const sectors = new Map<string, number>();
  for (const [k, v] of w) sectors.set(sectorOf(k), (sectors.get(sectorOf(k)) ?? 0) + v);
  for (const [sec, tot] of sectors) {
    if (tot > LIMITS.maxPerSector) for (const [k, v] of w) if (sectorOf(k) === sec) w.set(k, (v * LIMITS.maxPerSector) / tot);
  }

  // 4. Historical simulation of today's weights, then scale exposure down if drawdown or stress limits break.
  const dates = nifty.map((x) => x[0]).slice(-250);
  const simulate = (weights: Map<string, number>) => {
    const daily: number[] = [];
    const series = new Map(chosen.map((c) => [c.s.symbol, new Map((snap.prices[c.s.ticker]?.rows ?? []).map(([d, cl]) => [d, cl]))]));
    for (let i = 1; i < dates.length; i++) {
      let r = 0;
      for (const [sym, wt] of weights) {
        const m = series.get(sym)!;
        const a = m.get(dates[i - 1]);
        const b = m.get(dates[i]);
        if (a && b) r += wt * (b / a - 1);
      }
      daily.push(r);
    }
    const values = daily.reduce<number[]>((acc, r) => [...acc, acc[acc.length - 1] * (1 + r)], [1]);
    return { daily, values };
  };
  const stressOf = (weights: Map<string, number>) =>
    SCENARIOS.map((sc) => ({
      name: sc.name,
      description: sc.description,
      loss: -[...weights].reduce((acc, [sym, wt]) => {
        const c = chosen.find((x) => x.s.symbol === sym)!;
        return acc + wt * sc.shocks({ sector: c.s.sector, beta: c.beta });
      }, 0),
    }));

  let scale = 1;
  for (let iter = 0; iter < 20; iter++) {
    const scaled = new Map([...w].map(([k, v]) => [k, v * scale]));
    const mdd = maxDrawdown(simulate(scaled).values);
    const worst = Math.max(0, ...stressOf(scaled).map((s) => s.loss));
    if (mdd <= LIMITS.maxDrawdown && worst <= LIMITS.maxStressLoss) break;
    scale *= 0.9;
  }
  if (scale < 1) notes.push(`Exposure cut to ${(scale * 100).toFixed(0)}% to stay inside the drawdown and stress-loss limits; the rest is cash.`);
  const final = new Map([...w].map(([k, v]) => [k, Math.round(v * scale * 1000) / 1000]));

  const sim = simulate(final);
  const ann = mean(sim.daily) * 252;
  const vol = stdev(sim.daily) * Math.sqrt(252);
  const mdd = maxDrawdown(sim.values);
  const stress = stressOf(final);
  const invested = [...final.values()].reduce((a, b) => a + b, 0);
  const sectorWeights: Record<string, number> = {};
  for (const [k, v] of final) sectorWeights[sectorOf(k)] = (sectorWeights[sectorOf(k)] ?? 0) + v;
  const n0 = nifty.at(-250)?.[1] ?? nifty[0]?.[1];
  const n1 = nifty.at(-1)?.[1];

  return {
    positions: chosen
      .map((c) => ({
        symbol: c.s.symbol,
        sector: c.s.sector,
        p_beat: c.p,
        vol: c.vol,
        weight: final.get(c.s.symbol) ?? 0,
        note: `${Math.round(c.p * 100)}% chance to beat the Nifty; volatility ${(c.vol * 100).toFixed(0)}% a year.`,
      }))
      .sort((a, b) => b.weight - a.weight),
    cash: Math.max(0, 1 - invested),
    exposure_scale: scale,
    sector_weights: sectorWeights,
    metrics: {
      sharpe: vol ? (ann - LIMITS.riskFree * invested) / vol : 0,
      annual_return: ann,
      annual_vol: vol,
      max_drawdown: mdd,
      days: sim.daily.length,
      nifty_return: n0 && n1 ? n1 / n0 - 1 : 0,
    },
    stress,
    checks: [
      { rule: "Max 20% in any one stock", passed: [...final.values()].every((v) => v <= LIMITS.maxPerStock + 1e-9), detail: `Largest: ${(Math.max(0, ...final.values()) * 100).toFixed(1)}%` },
      { rule: "Max 40% in any one sector", passed: Object.values(sectorWeights).every((v) => v <= LIMITS.maxPerSector + 1e-9), detail: `Largest: ${(Math.max(0, ...Object.values(sectorWeights)) * 100).toFixed(1)}%` },
      { rule: "Max 15% drawdown (historical simulation)", passed: mdd <= LIMITS.maxDrawdown + 1e-9, detail: `${(mdd * 100).toFixed(1)}%` },
      { rule: "Max 10% loss in any stress scenario", passed: stress.every((s) => s.loss <= LIMITS.maxStressLoss + 1e-9), detail: `Worst: ${(Math.max(0, ...stress.map((s) => s.loss)) * 100).toFixed(1)}%` },
    ],
    notes: [
      ...notes,
      "The numbers above apply today's weights to the past year of prices. That is a stress check, not a track record: it uses hindsight.",
      "Paper portfolio only. No real money, no broker connection.",
    ],
  };
}
