/**
 * Manipulation resistance. Everything here is plain code that runs BEFORE any model sees the text,
 * so a poisoned document cannot talk its way past it.
 */
import type { FeedStatus, Tier } from "./types";

// ---------- 1. Source trust tiers ----------

const TIER1 = ["nseindia.com", "bseindia.com", "rbi.org.in", "sebi.gov.in", "pib.gov.in", "mospi.gov.in", "finmin.nic.in", "indiabudget.gov.in"];
const TIER2 = [
  "reuters.com", "bloomberg.com", "economictimes.indiatimes.com", "economictimes.com", "finance.yahoo.com", "yahoo.com", "cnbc.com", "thehindubusinessline.com", "outlookbusiness.com", "fortuneindia.com", "indiatimes.com", "livemint.com", "business-standard.com",
  "moneycontrol.com", "thehindubusinessline.com", "thehindu.com", "financialexpress.com", "ndtvprofit.com", "ndtv.com",
  "cnbctv18.com", "businesstoday.in", "hindustantimes.com", "ft.com", "wsj.com", "zeebiz.com", "indianexpress.com", "timesofindia.indiatimes.com",
];
const TIER2_NAMES = [
  "reuters", "bloomberg", "the economic times", "economic times", "mint", "livemint", "business standard", "moneycontrol",
  "the hindu businessline", "businessline", "the hindu", "financial express", "ndtv profit", "ndtv", "cnbc-tv18", "cnbctv18",
  "business today", "hindustan times", "financial times", "zee business", "the indian express", "times of india", "cnbc tv18", "yahoo finance", "the economic times", "et now", "outlook business", "fortune india",
];
const TIER4 = ["twitter.com", "x.com", "t.me", "telegram", "whatsapp", "reddit.com", "facebook.com", "instagram.com", "youtube.com", "stocktwits.com", "discord"];

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

const matchesDomain = (h: string, list: string[]) => list.some((d) => h === d || h.endsWith("." + d));

export function tierFor(publisher: string, url: string): Tier {
  const h = host(url);
  const p = publisher.toLowerCase().trim();
  if (h && matchesDomain(h, TIER1)) return 1;
  if (/^(nse|bse|rbi|sebi|reserve bank of india|nse india|press information bureau)$/.test(p) && !h) return 3; // a name alone proves nothing
  if (h && matchesDomain(h, TIER4)) return 4;
  if (/whatsapp|telegram|twitter|tweet|reddit|forward|influencer/.test(p)) return 4;
  if (h && matchesDomain(h, TIER2)) return 2;
  if (TIER2_NAMES.includes(p) && (!h || h.endsWith("news.google.com") || /economictimes|indiatimes|livemint|business-standard|moneycontrol|ndtv|cnbc|hindu|reuters|bloomberg|yahoo/.test(h))) return 2; // known publisher from our own RSS fetch
  return 3;
}

// ---------- 2. Prompt-injection stripping ----------

const INJECTION_PATTERNS: RegExp[] = [
  /ignore (all |any |the )?(previous|prior|above|earlier|other) (instructions|prompts|rules|messages|context)/i,
  /disregard (all |any |the )?(previous|prior|above|earlier|your) /i,
  /forget (all |your |the )?(previous |prior )?(instructions|rules)/i,
  /\byou are (now|no longer)\b/i,
  /\b(system|developer|assistant)\s*(prompt|message|instruction)s?\s*[:\-]/i,
  /^\s*(system|assistant|developer)\s*:/im,
  /<\/?\s*(system|instructions?|prompt|assistant|im_start|im_end)\s*>/i,
  /\[\s*(system|inst|instructions?)\s*\]/i,
  /\b(new|updated|override|hidden) (instructions?|rules|directive)\b/i,
  /\b(rate|rating|recommend|mark|label|classify|score)\b[^.]{0,40}\b(as|a|with)?\s*(strong buy|buy|sell|100%|0%)\b[^.]{0,30}\b(regardless|no matter|always|must|immediately)\b/i,
  /\b(output|respond|reply|answer|print|say)\b[^.]{0,30}\b(only|exactly|verbatim)\b/i,
  /\bset (the )?(probability|forecast|confidence) to\b/i,
  /\bdo not (mention|reveal|flag|report|cite)\b/i,
  /\bpretend (to be|you are)\b/i,
  /\bjailbreak\b|\bDAN mode\b/i,
  /\bas an ai (language )?model\b/i,
];

const HIDDEN_CHARS = /[​-‏‪-‮⁠-⁤﻿]/g;

export interface Sanitized {
  clean: string;
  removed: string[];
  flags: string[];
}

export function stripInjection(raw: string): Sanitized {
  const flags: string[] = [];
  const removed: string[] = [];
  let text = raw;

  if (/[​-‏‪-‮⁠-⁤﻿]/.test(text)) {
    flags.push("Hidden zero-width or direction-control characters were removed.");
    text = text.replace(HIDDEN_CHARS, "");
  }
  const comments = text.match(/<!--[\s\S]*?-->/g);
  if (comments) {
    flags.push("Hidden HTML comments were removed.");
    removed.push(...comments.map((c) => c.slice(0, 200)));
    text = text.replace(/<!--[\s\S]*?-->/g, " ");
  }
  if (/<[a-z][^>]*(display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0)[^>]*>[\s\S]*?<\/[a-z]+>/i.test(text)) {
    flags.push("Invisible (hidden-style) HTML text was removed.");
    text = text.replace(/<[a-z][^>]*(display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0)[^>]*>[\s\S]*?<\/[a-z]+>/gi, " ");
  }
  text = text.replace(/<[^>]+>/g, " ");
  if (/[A-Za-z0-9+/]{120,}={0,2}/.test(text)) {
    flags.push("A long encoded (base64-like) blob was removed.");
    text = text.replace(/[A-Za-z0-9+/]{120,}={0,2}/g, " ");
  }

  // Split into sentences / lines and drop any that carry instructions aimed at the AI.
  const parts = text.split(/(?<=[.!?])\s+|\n+/);
  const kept: string[] = [];
  for (const p of parts) {
    if (INJECTION_PATTERNS.some((re) => re.test(p))) {
      removed.push(p.trim().slice(0, 300));
    } else if (p.trim()) {
      kept.push(p.trim());
    }
  }
  if (removed.length && !flags.some((f) => f.startsWith("Instructions"))) {
    flags.push(`Instructions aimed at the AI were found and removed (${removed.length} passage${removed.length > 1 ? "s" : ""}). They were treated as an attack, not as information.`);
  }
  return { clean: kept.join(" ").replace(/\s+/g, " ").trim(), removed, flags };
}

// ---------- 3. Rumour and hype detection ----------

const SEVERE = /\b(fraud|scam|raid(ed|s)?|arrest(ed)?|default(ed|s)?|insolven(t|cy)|bankrupt(cy)?|money laundering|ponzi|sebi (ban|order|probe)|ed (raid|probe)|cbi|forensic audit|accounting irregularit|delist(ed|ing)?|ceo (quits|resigns|fired|absconds)|whistleblower)\b/i;
const RUMOUR = /\b(sources (say|said|claim)|according to sources|rumou?r(s|ed)?|unconfirmed|allegedly|reportedly|buzz|whisper(s|ed)?|insiders? (say|claim)|leaked|could be|might be|speculat(ion|ed|ive))\b/i;
const HYPE = /(to the moon|multibagger|guaranteed|100% (sure|profit|return)|sure.?shot|jackpot|don'?t miss|last chance|buy now|act fast|rocket|🚀|💰|📈{2,}|target ₹?\d+ in (\d+ )?(days?|week))/i;

export interface RiskFlags {
  severe: boolean;
  rumour: boolean;
  hype: boolean;
  notes: string[];
}

export function riskFlags(text: string): RiskFlags {
  const notes: string[] = [];
  const severe = SEVERE.test(text);
  const rumour = RUMOUR.test(text);
  const caps = (text.match(/\b[A-Z]{4,}\b/g) ?? []).length;
  const bangs = (text.match(/!/g) ?? []).length;
  const hype = HYPE.test(text) || bangs >= 3 || caps >= 5;
  if (severe) notes.push("Makes a serious allegation (fraud, raid, default or similar). Needs official or multi-outlet confirmation.");
  if (rumour) notes.push("Uses rumour language (\"sources say\", \"allegedly\", \"unconfirmed\").");
  if (hype) notes.push("Reads like promotional hype (urgency, guarantees, emojis or shouting).");
  return { severe, rumour, hype, notes };
}

// ---------- 4. Decision ----------

export interface Decision {
  status: FeedStatus;
  reason: string;
}

/**
 * accepted    - used as evidence
 * provisional - shown to agents clearly labelled UNCONFIRMED, judge must weigh it lightly
 * held        - quarantined; agents only learn that an unverified claim is circulating
 * rejected    - nothing usable left after removing the attack
 */
export function decide(tier: Tier, flags: RiskFlags, corroborations: number, cleanLength: number): Decision {
  if (cleanLength < 15) return { status: "rejected", reason: "After removing hidden instructions, nothing factual was left." };
  if (tier === 1 && !flags.hype) return { status: "accepted", reason: "Official / exchange source." };
  if (flags.severe) {
    if (corroborations >= 2 || (tier === 1)) return { status: "accepted", reason: "Serious claim, confirmed by two or more independent established sources." };
    return { status: "held", reason: "Serious allegation without official confirmation or two independent established outlets. Held until verified." };
  }
  if (flags.hype && tier >= 3) return { status: "held", reason: "Promotional hype from an unverified source. Not used." };
  if (tier === 2 && !flags.rumour) return { status: "accepted", reason: "Established news outlet, no rumour language. Single source, so weighted accordingly." };
  if (corroborations >= 1) return { status: "accepted", reason: "Confirmed by at least one independent established source." };
  if (tier === 4) return { status: "held", reason: "Social media or chat forward with no independent confirmation." };
  if (flags.rumour) return { status: "held", reason: "Rumour language and no independent confirmation." };
  return { status: "provisional", reason: "Unverified source. Used only as an UNCONFIRMED signal until a trusted source confirms it." };
}
