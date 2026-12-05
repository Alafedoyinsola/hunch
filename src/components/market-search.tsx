"use client";

/**
 * Search over the markets on the page, plus three jumps: paste a wallet to
 * open its trader profile, a market id or market link to open that market.
 * Press "/" anywhere on the page to focus it, Esc to clear.
 */
import Link from "next/link";
import { useEffect, useRef } from "react";
import { shortAddr, type MarketSummary } from "@/lib/market";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export type Jump = { href: string; label: string; hint: string } | null;

/** Work out whether the query is something we can jump straight to. */
export function jumpFor(raw: string, markets: MarketSummary[]): Jump {
  const q = raw.trim();
  if (!q) return null;
  const link = q.match(/\/m\/(\d{1,16})/);
  const id = link?.[1] ?? (/^\d{6,16}$/.test(q) ? q : null);
  if (id) {
    const m = markets.find((x) => x.id === id);
    return { href: `/m/${id}`, label: m ? "Open market" : "Open market " + id, hint: m ? (m.meta?.question ?? m.name) : "Market id" };
  }
  const tail = q.split(/[/?#]/).filter(Boolean).pop() ?? "";
  const addr = BASE58.test(q) ? q : BASE58.test(tail) && /\/u\//.test(q) ? tail : null;
  if (addr) {
    const m = markets.find((x) => x.pda === addr);
    if (m) return { href: `/m/${m.id}`, label: "Open market", hint: m.meta?.question ?? m.name };
    return { href: `/u/${addr}`, label: "View trader profile", hint: shortAddr(addr) };
  }
  return null;
}

/** Text match across question, rules, category and source. Every word must hit. */
export function matches(m: MarketSummary, raw: string): boolean {
  const words = raw.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [m.meta?.question ?? m.name, m.meta?.category, m.meta?.rules, m.meta?.source].filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => hay.includes(w));
}

export function MarketSearch({ value, onChange, jump, count }: { value: string; onChange: (v: string) => void; jump: Jump; count: number }) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        ref.current?.focus();
        ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="relative">
      <label className="group flex h-12 items-center gap-3 rounded-full border border-ink/15 bg-card px-4 transition-colors focus-within:border-ink">
        <svg viewBox="0 0 20 20" className="size-[18px] shrink-0 text-ink-3 group-focus-within:text-ink" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <circle cx="8.5" cy="8.5" r="5.5" />
          <path d="m13 13 4 4" strokeLinecap="round" />
        </svg>
        <input
          ref={ref}
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              onChange("");
              ref.current?.blur();
            }
            if (e.key === "Enter" && jump) window.location.assign(jump.href);
          }}
          placeholder="Search markets, or paste a wallet or market link"
          aria-label="Search markets"
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3 [&::-webkit-search-cancel-button]:hidden"
        />
        {value ? (
          <>
            {jump ? null : (
              <span className="num hidden shrink-0 text-[12px] text-ink-3 sm:inline" aria-live="polite">
                {count} result{count === 1 ? "" : "s"}
              </span>
            )}
            <button type="button" onClick={() => onChange("")} aria-label="Clear search" className="grid size-7 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-paper-2 hover:text-ink">
              <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="m4 4 8 8M12 4l-8 8" strokeLinecap="round" />
              </svg>
            </button>
          </>
        ) : (
          <kbd className="num hidden shrink-0 rounded-md border border-ink/15 px-1.5 py-0.5 text-[11px] text-ink-3 sm:inline">/</kbd>
        )}
      </label>
      {jump ? (
        <Link
          href={jump.href}
          className="mt-2 flex items-center justify-between gap-3 rounded-2xl border border-ink bg-ink px-4 py-3 text-paper transition-opacity hover:opacity-90"
        >
          <span className="min-w-0">
            <span className="block text-[13px] font-semibold">{jump.label} →</span>
            <span className="block truncate text-[12px] text-paper/65">{jump.hint}</span>
          </span>
          <kbd className="hidden shrink-0 rounded-md border border-paper/25 px-1.5 py-0.5 text-[11px] text-paper/70 sm:inline">Enter</kbd>
        </Link>
      ) : null}
    </div>
  );
}
