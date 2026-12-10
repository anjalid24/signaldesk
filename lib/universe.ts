export type Sector =
  | "Energy"
  | "IT"
  | "Banking"
  | "Telecom"
  | "FMCG"
  | "Infrastructure"
  | "Pharma"
  | "Auto";

export interface Stock {
  symbol: string; // NSE symbol, e.g. RELIANCE
  ticker: string; // Yahoo ticker, e.g. RELIANCE.NS
  name: string;
  sector: Sector;
  aliases: string[]; // words used to spot the company in a news item
}

export const BENCHMARK = { ticker: "^NSEI", name: "Nifty 50" };

export const UNIVERSE: Stock[] = [
  { symbol: "RELIANCE", ticker: "RELIANCE.NS", name: "Reliance Industries", sector: "Energy", aliases: ["reliance", "ril", "jio"] },
  { symbol: "TCS", ticker: "TCS.NS", name: "Tata Consultancy Services", sector: "IT", aliases: ["tcs", "tata consultancy"] },
  { symbol: "INFY", ticker: "INFY.NS", name: "Infosys", sector: "IT", aliases: ["infosys", "infy"] },
  { symbol: "HDFCBANK", ticker: "HDFCBANK.NS", name: "HDFC Bank", sector: "Banking", aliases: ["hdfc bank", "hdfcbank"] },
  { symbol: "ICICIBANK", ticker: "ICICIBANK.NS", name: "ICICI Bank", sector: "Banking", aliases: ["icici bank", "icicibank", "icici"] },
  { symbol: "SBIN", ticker: "SBIN.NS", name: "State Bank of India", sector: "Banking", aliases: ["state bank of india", "sbi", "sbin"] },
  { symbol: "BHARTIARTL", ticker: "BHARTIARTL.NS", name: "Bharti Airtel", sector: "Telecom", aliases: ["bharti airtel", "airtel", "bhartiartl"] },
  { symbol: "ITC", ticker: "ITC.NS", name: "ITC", sector: "FMCG", aliases: ["itc"] },
  { symbol: "HINDUNILVR", ticker: "HINDUNILVR.NS", name: "Hindustan Unilever", sector: "FMCG", aliases: ["hindustan unilever", "hul", "hindunilvr"] },
  { symbol: "LT", ticker: "LT.NS", name: "Larsen & Toubro", sector: "Infrastructure", aliases: ["larsen & toubro", "larsen and toubro", "l&t"] },
  { symbol: "SUNPHARMA", ticker: "SUNPHARMA.NS", name: "Sun Pharmaceutical", sector: "Pharma", aliases: ["sun pharma", "sun pharmaceutical", "sunpharma"] },
  { symbol: "MARUTI", ticker: "MARUTI.NS", name: "Maruti Suzuki", sector: "Auto", aliases: ["maruti", "maruti suzuki"] },
];

export function findStock(symbol: string): Stock | undefined {
  const s = symbol.toUpperCase().replace(/\.NS$/, "");
  return UNIVERSE.find((x) => x.symbol === s);
}

/** Macro themes and the sectors they move. Used to re-run only the stocks a news item affects. */
export const MACRO_THEMES: { theme: string; keywords: string[]; sectors: Sector[] }[] = [
  { theme: "Interest rates / RBI policy", keywords: ["repo rate", "rate hike", "rate cut", "hikes rates", "cuts rates", "monetary policy", "rbi", "reserve bank", "basis points", "bps", "crr", "slr"], sectors: ["Banking", "Auto", "Infrastructure", "FMCG"] },
  { theme: "Inflation", keywords: ["inflation", "cpi", "wpi"], sectors: ["Banking", "FMCG", "Auto"] },
  { theme: "Crude oil", keywords: ["crude", "brent", "oil price", "opec"], sectors: ["Energy", "Auto", "FMCG"] },
  { theme: "Rupee / US economy", keywords: ["rupee", "dollar", "us fed", "federal reserve", "h-1b", "h1b", "us tariff"], sectors: ["IT", "Pharma"] },
  { theme: "Monsoon / rural demand", keywords: ["monsoon", "rainfall", "rural demand", "kharif", "rabi"], sectors: ["FMCG", "Auto"] },
  { theme: "Telecom regulation", keywords: ["trai", "spectrum", "tariff hike", "agr dues"], sectors: ["Telecom"] },
  { theme: "Government capex / budget", keywords: ["union budget", "capex", "infrastructure spending", "budget"], sectors: ["Infrastructure", "Banking"] },
];
