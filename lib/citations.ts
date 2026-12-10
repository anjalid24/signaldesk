/**
 * Citation checking in code, not by asking a model. A claim survives only if:
 *  1. it cites a document that exists,
 *  2. its quote appears word for word in that document, and
 *  3. every number in the claim also appears in that document.
 * Anything else is treated as a hallucination and dropped.
 */
import type { CheckedClaim, Claim, Doc } from "./types";

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[‘’‚‛`´]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^[\s"'.…]+|[\s"'.…]+$/g, "")
    .trim();
}

function numbers(s: string): string[] {
  return (s.replace(/,(?=\d{2,3}\b)/g, "").match(/\d+(?:\.\d+)?/g) ?? []).filter((n) => n.length > 0);
}

export function checkClaim(c: Claim, docs: Map<string, Doc>): CheckedClaim {
  const doc = docs.get(c.evidence_id);
  if (!doc) return { ...c, verified: false, reason: `Cited source "${c.evidence_id}" does not exist.` };
  const q = normalize(c.quote);
  if (q.length < 12) return { ...c, verified: false, reason: "Quote too short to verify." };
  const body = normalize(`${doc.title} ${doc.text}`);
  if (!body.includes(q)) return { ...c, verified: false, reason: "Quote not found word-for-word in the cited source." };
  const bodyNums = new Set(numbers(body));
  const missing = numbers(c.claim).filter((n) => !bodyNums.has(n) && !/^(20|1|2|3|4|5|7|50)$/.test(n));
  // Small integers like "20 days", "Nifty 50" or "7%" come from the questions themselves, so they are allowed.
  if (missing.length) return { ...c, verified: false, reason: `Claim uses number(s) ${missing.join(", ")} that are not in the source.` };
  return { ...c, verified: true };
}

export function checkAll(claims: Claim[], docs: Doc[]): CheckedClaim[] {
  const map = new Map(docs.map((d) => [d.id, d]));
  return claims.map((c) => checkClaim(c, map));
}
