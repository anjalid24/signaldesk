"use client";
import { useState } from "react";
import type { CheckedClaim, Doc } from "@/lib/types";

export const pct = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`;
export const signed = (x: number, d = 1) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(d)}%`;
export const inr = (x: number) => "₹" + x.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export function Disclaimer({ compact = false }: { compact?: boolean }) {
  return (
    <p className={`text-amber-900 ${compact ? "text-xs mt-3" : "text-sm"}`}>
      <strong>Education, not investment advice.</strong> These are probability estimates and can be wrong. Past prices do not
      predict future returns. Paper trading only: no real money, no broker connection. Talk to a SEBI-registered adviser before
      investing.
    </p>
  );
}

export function Spark({ data, up }: { data: number[]; up: boolean }) {
  if (!data?.length) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${30 - ((v - min) / (max - min || 1)) * 28 - 1}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" className="w-full h-8" preserveAspectRatio="none" aria-hidden>
      <polyline points={pts} fill="none" stroke={up ? "#15803d" : "#b91c1c"} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const TIER_STYLE: Record<number, string> = {
  1: "bg-emerald-100 text-emerald-900",
  2: "bg-sky-100 text-sky-900",
  3: "bg-amber-100 text-amber-900",
  4: "bg-rose-100 text-rose-900",
};
const TIER_NAME: Record<number, string> = { 1: "Official data", 2: "News outlet", 3: "Unverified", 4: "Social / chat" };

export function TierBadge({ tier }: { tier: number }) {
  return <span className={`text-[10px] px-1.5 py-0.5 rounded ${TIER_STYLE[tier]}`}>T{tier} · {TIER_NAME[tier]}</span>;
}

export function ClaimRow({ c, docs }: { c: CheckedClaim; docs: Doc[] }) {
  const [open, setOpen] = useState(false);
  const doc = docs.find((d) => d.id === c.evidence_id);
  return (
    <li className={`text-sm leading-snug ${c.verified ? "" : "opacity-60"}`}>
      <div className="flex gap-1.5 items-start">
        <span className={c.verified ? "text-emerald-700" : "text-rose-700"} title={c.verified ? "Quote verified in source" : "Dropped"}>
          {c.verified ? "✓" : "✗"}
        </span>
        <span className={c.verified ? "" : "line-through"}>{c.claim}</span>
      </div>
      <div className="ml-5 mt-0.5 flex flex-wrap gap-1 items-center">
        <button onClick={() => setOpen(!open)} className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-stone-200 hover:bg-stone-300">
          {c.evidence_id} {open ? "▴" : "▾"}
        </button>
        {doc && <TierBadge tier={doc.tier} />}
        {!c.verified && <span className="text-[11px] text-rose-700">Dropped: {c.reason}</span>}
      </div>
      {open && (
        <div className="ml-5 mt-1 p-2 rounded bg-white border border-stone-200 text-xs space-y-1">
          <div>
            <span className="text-stone-500">Quoted passage: </span>
            <mark className="bg-yellow-100">“{c.quote}”</mark>
          </div>
          {doc ? (
            <>
              <div><span className="text-stone-500">Source: </span>{doc.publisher} · {doc.title}</div>
              <div><span className="text-stone-500">Fetched: </span>{new Date(doc.fetched_at).toLocaleString("en-IN")} via {doc.source}</div>
              {doc.published && <div><span className="text-stone-500">Published: </span>{doc.published}</div>}
              <div className="break-all"><span className="text-stone-500">Endpoint: </span><code>{doc.endpoint}</code></div>
              {doc.url.startsWith("http") && (
                <a className="text-sky-700 underline" href={doc.url} target="_blank" rel="noreferrer">Open source</a>
              )}
            </>
          ) : (
            <div className="text-rose-700">No such source exists.</div>
          )}
        </div>
      )}
    </li>
  );
}

export function ProbBar({ p, base }: { p: number; base: number }) {
  return (
    <div className="relative h-3 rounded bg-stone-200 overflow-visible">
      <div className="h-3 rounded bg-indigo-600" style={{ width: pct(p) }} />
      <div className="absolute -top-1 h-5 w-0.5 bg-stone-800" style={{ left: pct(base) }} title={`Historical base rate ${pct(base)}`} />
    </div>
  );
}
