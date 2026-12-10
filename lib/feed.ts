/**
 * The "add to feed" pipeline. Pure code: sanitize -> trust tier -> rumour/hype flags -> cross-source
 * confirmation -> decision -> which stocks it affects. No model sees the item until this has run.
 */
import { createHash } from "node:crypto";
import { allStoredDocs } from "./data";
import { decide, riskFlags, stripInjection, tierFor } from "./security";
import { TIER_LABEL, type Doc, type FeedStatus, type Tier } from "./types";
import { MACRO_THEMES, UNIVERSE } from "./universe";

export interface FeedInput {
  text: string;
  source_url?: string;
  publisher?: string;
}

export interface FeedVerdict {
  id: string;
  received_at: string;
  status: FeedStatus;
  reason: string;
  tier: Tier;
  tier_label: string;
  publisher: string;
  source_url: string;
  clean_text: string;
  removed_passages: string[];
  security_flags: string[];
  risk_notes: string[];
  corroborated_by: { id: string; publisher: string; title: string }[];
  affected_symbols: string[];
  affected_reason: string;
  doc: Doc | null; // the citable document agents will see (null if held/rejected)
}

const STOP = new Set("the a an of to in on for and or is are was were be by with at from as its it this that has have had will would says said over into after than more less up down".split(" "));

// Company names and market boilerplate don't count as confirming an event.
const NAME_WORDS = new Set(UNIVERSE.flatMap((u) => [u.symbol, u.name, ...u.aliases].join(" ").toLowerCase().split(/[^a-z0-9&]+/)));
const GENERIC = new Set("share shares stock stocks price prices today live nse bse market markets india indian ltd limited company news latest update updates breaking crore rupees target sensex nifty trade trading investors".split(" "));

function keywords(s: string): Set<string> {
  return new Set(
    s.toLowerCase().replace(/[^a-z0-9& ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)),
  );
}

export function affected(text: string): { symbols: string[]; reason: string } {
  const t = ` ${text.toLowerCase()} `;
  const direct = UNIVERSE.filter((s) =>
    [s.symbol.toLowerCase(), ...s.aliases].some((a) => new RegExp(`(^|[^a-z])${a.replace(/[.*+?^${}()|[\]\\&]/g, "\\$&")}([^a-z]|$)`).test(t)),
  );
  if (direct.length) return { symbols: direct.map((s) => s.symbol), reason: `Mentions ${direct.map((s) => s.name).join(", ")}.` };
  const themes = MACRO_THEMES.filter((m) => m.keywords.some((k) => t.includes(k)));
  if (themes.length) {
    const sectors = new Set(themes.flatMap((m) => m.sectors));
    const syms = UNIVERSE.filter((s) => sectors.has(s.sector)).map((s) => s.symbol);
    return { symbols: syms, reason: `Macro news (${themes.map((m) => m.theme).join("; ")}) that mainly affects ${[...sectors].join(", ")} stocks.` };
  }
  return { symbols: [], reason: "Does not mention any tracked company or a macro theme we map to sectors." };
}

function corroborate(clean: string, symbols: string[], ownPublisher: string, session: Doc[]): Doc[] {
  const kw = keywords(clean);
  const pool = [...allStoredDocs(), ...session.filter((d) => d.status === "accepted")];
  const seen = new Set<string>();
  const out: Doc[] = [];
  for (const d of pool) {
    if (d.tier > 2) continue;
    if (d.publisher.toLowerCase() === ownPublisher.toLowerCase()) continue;
    if (symbols.length && d.symbol && !symbols.includes(d.symbol)) continue;
    const dk = keywords(`${d.title} ${d.text}`);
    const overlap = [...kw].filter((w) => dk.has(w) && !NAME_WORDS.has(w) && !GENERIC.has(w)).length;
    if (overlap >= 3 && !seen.has(d.publisher.toLowerCase())) {
      seen.add(d.publisher.toLowerCase());
      out.push(d);
    }
  }
  return out;
}

export function verifyFeedItem(input: FeedInput, session: Doc[] = []): FeedVerdict {
  const received_at = new Date().toISOString();
  const raw = (input.text ?? "").slice(0, 8000);
  const url = (input.source_url ?? "").trim();
  const publisher = (input.publisher ?? "").trim() || (url ? safeHost(url) : "Unknown (pasted, no source)");
  const id = "FEED-" + createHash("sha1").update(raw + url).digest("hex").slice(0, 8);

  const san = stripInjection(raw);
  const tier = tierFor(publisher, url);
  const flags = riskFlags(san.clean);
  const { symbols, reason: affected_reason } = affected(san.clean);
  const corr = corroborate(san.clean, symbols, publisher, session);
  const d = decide(tier, flags, corr.length, san.clean.length);

  const usable = d.status === "accepted" || d.status === "provisional";
  const doc: Doc | null = usable
    ? {
        id,
        kind: "feed",
        tier,
        publisher,
        title: san.clean.slice(0, 140),
        text: san.clean,
        url: url || "(pasted into the feed box, no link)",
        source: "User feed box",
        endpoint: "POST /api/feed",
        fetched_at: received_at,
        status: d.status,
      }
    : null;

  return {
    id,
    received_at,
    status: d.status,
    reason: d.reason,
    tier,
    tier_label: TIER_LABEL[tier],
    publisher,
    source_url: url,
    clean_text: san.clean,
    removed_passages: san.removed,
    security_flags: san.flags,
    risk_notes: flags.notes,
    corroborated_by: corr.map((c) => ({ id: c.id, publisher: c.publisher, title: c.title })),
    affected_symbols: usable ? symbols : [],
    affected_reason: usable ? affected_reason : `Not re-running any analysis: item is ${d.status}. ${affected_reason}`,
    doc,
  };
}

function safeHost(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Unknown (invalid link)";
  }
}
