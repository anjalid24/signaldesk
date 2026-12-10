export type Tier = 1 | 2 | 3 | 4;

export const TIER_LABEL: Record<Tier, string> = {
  1: "Exchange / official data",
  2: "Established news outlet",
  3: "Unknown or unverified source",
  4: "Social media / chat forward",
};

/** Raw snapshot written by scripts/fetch-data.ts and refreshed at runtime. */
export interface PriceSeries {
  ticker: string;
  source: string;
  endpoint: string;
  fetched_at: string;
  rows: [string, number, number][]; // [date, close, volume]
}

export interface NewsItem {
  title: string;
  publisher: string;
  publisher_url: string;
  link: string;
  published: string;
}

export interface FilingItem {
  subject: string;
  text: string;
  date: string;
  link: string;
}

export interface Snapshot {
  fetched_at: string;
  prices: Record<string, PriceSeries>;
  news: Record<string, { source: string; endpoint: string; fetched_at: string; items: NewsItem[] }>;
  filings: Record<string, { source: string; endpoint: string; fetched_at: string; items: FilingItem[] }>;
  errors: string[];
}

/** A citable source document. Every agent claim must point to one of these and quote it exactly. */
export interface Doc {
  id: string;
  kind: "price" | "baserate" | "news" | "filing" | "feed";
  symbol?: string;
  tier: Tier;
  publisher: string;
  title: string;
  text: string;
  url: string;
  source: string; // provider name
  endpoint: string; // exact request used
  fetched_at: string;
  published?: string;
  status?: FeedStatus; // for feed docs
}

export type FeedStatus = "accepted" | "provisional" | "held" | "rejected";

export interface Claim {
  claim: string;
  evidence_id: string;
  quote: string;
}

export interface CheckedClaim extends Claim {
  verified: boolean;
  reason?: string; // why it was dropped
}

export interface AgentOutput {
  role: "bull" | "bear" | "skeptic";
  summary: string;
  claims: CheckedClaim[];
}

export interface QuestionForecast {
  id: string;
  question: string;
  base_rate: number;
  probability: number;
  plain_explanation: string;
  rationale: CheckedClaim[];
  fell_back_to_base_rate: boolean;
}

export interface DebateResult {
  symbol: string;
  created_at: string;
  agents: AgentOutput[];
  forecasts: QuestionForecast[];
  plain_summary: string;
  what_would_change_my_mind: string;
  key_risks: string[];
  docs: Doc[];
  dropped_claims: number;
  total_claims: number;
  usage: { model: string; inputTokens: number; outputTokens: number; costUsd: number }[];
  feed_items_considered: { id: string; status: FeedStatus }[];
}
