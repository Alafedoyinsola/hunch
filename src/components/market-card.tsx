"use client";

import Link from "next/link";
import { autoTag, isCrowd } from "@/lib/auto";
import { cents, questionOf, usd, type MarketSummary } from "@/lib/market";
import { Countdown, OddsBar, Sparkline, StatusPill, Tween, cx } from "./ui";

export function Delta({ now, before, className }: { now: number; before: number; className?: string }) {
  const d = Math.round((now - before) * 100);
  if (d === 0) return <span className={cx("num text-[12px] text-ink-3", className)}>±0</span>;
  return (
    <span className={cx("num text-[12px] font-semibold", d > 0 ? "text-yes" : "text-no", className)}>
      {d > 0 ? "▲" : "▼"} {Math.abs(d)} pts
    </span>
  );
}

export function MarketCard({ m, index = 0 }: { m: MarketSummary; index?: number }) {
  const q = questionOf(m);
  return (
    <article className="group relative flex animate-rise flex-col border-t border-ink pt-3" style={{ animationDelay: `${Math.min(index, 10) * 40}ms` }}>
      <div className="flex items-center justify-between gap-2">
        <p className="kicker">
          {m.meta?.category ?? "Market"}
          {m.meta?.auto ? <span title={autoTag(m.meta.auto)} className="ml-1.5 text-ink-2">· ⚡ {isCrowd(m.meta.auto) ? `${m.crowd ?? 0}/${m.meta.auto.target} traders` : "Auto"}</span> : null}
        </p>
        {m.status === "open" ? <Countdown endTs={m.endTs} className="text-[11px] text-ink-3" /> : <StatusPill status={m.status} winningSide={m.winningSide} />}
      </div>
      <Link href={`/m/${m.id}`} className="mt-2 block">
        <h3 className="line-clamp-3 min-h-[3.3em] font-serif text-[23px] leading-[1.1] tracking-[-0.01em] decoration-1 underline-offset-[5px] group-hover:underline">{q}</h3>
        <span className="absolute inset-0" aria-hidden />
      </Link>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <p className="font-serif text-[44px] leading-[0.9] tracking-[-0.02em]">
            <Tween value={m.price * 100} format={(v) => `${Math.round(v)}%`} className={m.price >= 0.5 ? "text-yes" : "text-no"} />
          </p>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-[12px] text-ink-3">chance</span>
            <Delta now={m.price} before={m.price24h} />
          </div>
        </div>
        <Sparkline points={m.spark} width={130} height={46} />
      </div>
      <OddsBar price={m.price} className="mt-3" />
      <div className="relative z-10 mt-3 grid grid-cols-2 gap-2">
        <Link href={`/m/${m.id}?side=yes`} className={cx("flex h-9 items-center justify-between rounded-lg bg-yes-soft px-3 text-[13px] font-semibold text-yes-deep transition-colors hover:bg-yes hover:text-on-solid", m.status !== "open" && "pointer-events-none opacity-50")}>
          Yes <span className="num">{cents(m.price)}</span>
        </Link>
        <Link href={`/m/${m.id}?side=no`} className={cx("flex h-9 items-center justify-between rounded-lg bg-no-soft px-3 text-[13px] font-semibold text-no-deep transition-colors hover:bg-no hover:text-on-solid", m.status !== "open" && "pointer-events-none opacity-50")}>
          No <span className="num">{cents(1 - m.price)}</span>
        </Link>
      </div>
      <p className="num mt-2.5 text-[11px] text-ink-3">
        {usd(m.volume, { compact: true })} vol · {m.traders} trader{m.traders === 1 ? "" : "s"} · {usd(m.vaultBalance || 0, { compact: true })} pool
      </p>
    </article>
  );
}
