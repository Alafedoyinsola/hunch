"use client";

/**
 * A live market card for any website, via <iframe>. It sits above the site
 * chrome (the header hides itself on /embed) and follows ?theme=light|dark.
 */
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useMarket } from "@/lib/client/api";
import { siteUrl } from "@/lib/config";
import { cents, questionOf, timeLeft, usd } from "@/lib/market";
import type { MarketDetail } from "@/lib/server/chain";
import { Delta } from "./market-card";
import { OddsBar, Sparkline, Tween, cx } from "./ui";

export function EmbedCard({ initial }: { initial: MarketDetail }) {
  const { data } = useMarket(initial.id, initial);
  const m = data ?? initial;
  const theme = useSearchParams().get("theme");

  useEffect(() => {
    if (theme === "dark" || theme === "light") document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const link = `${siteUrl()}/m/${m.id}`;
  const open = m.status === "open";
  return (
    <div className="fixed inset-0 z-[100] overflow-hidden bg-paper p-3">
      <div className="flex h-full flex-col rounded-2xl border border-rule bg-card p-4">
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">
          <span>{m.meta?.category ?? "Market"}</span>
          <span className="num">{open ? timeLeft(m.endTs) : m.status === "resolved" ? `Resolved ${m.winningSide === 1 ? "YES" : "NO"}` : "Awaiting result"}</span>
        </div>
        <a href={link} target="_blank" rel="noopener" className="mt-2 line-clamp-2 font-serif text-[24px] leading-[1.08] tracking-[-0.01em] hover:underline">
          {questionOf(m)}
        </a>
        <div className="mt-auto flex items-end justify-between gap-3 pt-3">
          <div>
            <p className="font-serif text-[46px] leading-[0.85] tracking-[-0.03em]">
              <Tween value={m.price * 100} format={(v) => `${Math.round(v)}%`} className={m.price >= 0.5 ? "text-yes" : "text-no"} />
            </p>
            <div className="mt-1 flex items-center gap-2 text-[12px] text-ink-3">
              chance of yes <Delta now={m.price} before={m.price24h} />
            </div>
          </div>
          <Sparkline points={m.spark} width={120} height={42} />
        </div>
        <OddsBar price={m.price} className="mt-3" />
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(["yes", "no"] as const).map((s) => (
            <a
              key={s}
              href={`${link}?side=${s}`}
              target="_blank"
              rel="noopener"
              className={cx(
                "flex h-10 items-center justify-between rounded-lg px-3 text-[14px] font-semibold transition-colors",
                s === "yes" ? "bg-yes-soft text-yes-deep hover:bg-yes hover:text-on-solid" : "bg-no-soft text-no-deep hover:bg-no hover:text-on-solid",
                !open && "pointer-events-none opacity-50",
              )}
            >
              {s === "yes" ? "Yes" : "No"} <span className="num">{cents(s === "yes" ? m.price : 1 - m.price)}</span>
            </a>
          ))}
        </div>
        <div className="num mt-2.5 flex items-center justify-between text-[11px] text-ink-3">
          <span>
            {usd(m.volume, { compact: true })} vol · {m.traders} trader{m.traders === 1 ? "" : "s"}
          </span>
          <a href={siteUrl()} target="_blank" rel="noopener" className="font-sans font-semibold text-ink-2 hover:text-ink">
            Hunch · pm-AMM on Solana ↗
          </a>
        </div>
      </div>
    </div>
  );
}
