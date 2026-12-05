"use client";

import Link from "next/link";
import { useLeaders } from "@/lib/client/api";
import { useHunchWallet } from "@/lib/client/wallet";
import { useNow } from "@/lib/client/use-now";
import { ago, usd } from "@/lib/market";
import type { Leader } from "@/lib/server/chain";
import { cx } from "./ui";
import { TraderName } from "./trader-name";

interface Badge {
  icon: string;
  name: string;
  hint: string;
  pick: (ls: Leader[]) => Leader | undefined;
}

const BADGES: Badge[] = [
  { icon: "🎯", name: "Sharp", hint: "Best profit so far", pick: (ls) => ls.find((l) => l.pnl > 0) },
  { icon: "🔥", name: "Degen", hint: "Most trades", pick: (ls) => [...ls].sort((a, b) => b.trades - a.trades)[0] },
  { icon: "🐋", name: "Whale", hint: "Biggest volume", pick: (ls) => [...ls].sort((a, b) => b.volume - a.volume)[0] },
  { icon: "🧠", name: "Contrarian", hint: "Most buys under 30¢", pick: (ls) => [...ls].filter((l) => l.contrarian > 0).sort((a, b) => b.contrarian - a.contrarian)[0] },
];

export function LeadersScreen() {
  const { data, isLoading, error } = useLeaders();
  const wallet = useHunchWallet();
  const now = useNow(30_000);
  const me = wallet.publicKey?.toBase58();
  const leaders = data ?? [];
  const myRank = me ? leaders.findIndex((l) => l.trader === me) : -1;

  const badgeOf = new Map<string, Badge[]>();
  // Badges go to outside traders: not market makers trading their own books, not the team.
  const players = leaders.filter((l) => !l.creator && !l.team);
  for (const b of BADGES) {
    const w = b.pick(players);
    if (w) badgeOf.set(w.trader, [...(badgeOf.get(w.trader) ?? []), b]);
  }

  return (
    <div className="pb-16 pt-8 sm:pt-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink pb-5">
        <div>
          <p className="kicker">Leaderboard</p>
          <h1 className="mt-2 font-serif text-[44px] leading-[0.95] tracking-[-0.02em] sm:text-[60px]">Who&apos;s calling it.</h1>
          <p className="mt-3 max-w-[560px] text-[15px] text-ink-2">
            Every trader ranked by profit, rebuilt from Solana: cash in and out of each trade, plus open positions at live pm-AMM odds.
          </p>
        </div>
        <Link href="/play" className="inline-flex h-11 items-center rounded-full bg-ink px-6 text-[14px] font-semibold text-paper">
          Swipe to get on the board →
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {BADGES.map((b) => {
          const w = b.pick(players);
          return (
            <div key={b.name} className="glass-pop rounded-2xl border border-rule bg-card p-4">
              <p className="flex items-center gap-2 text-[13px] font-semibold">
                <span className="text-[20px]" aria-hidden>
                  {b.icon}
                </span>
                {b.name}
              </p>
              <p className="mt-0.5 text-[12px] text-ink-3">{b.hint}</p>
              <p className={cx("num mt-3 truncate text-[15px] font-semibold", !w && "text-ink-3")}>{w ? <TraderName addr={w.trader} className="text-ink" /> : isLoading ? "…" : "Up for grabs"}</p>
            </div>
          );
        })}
      </div>

      {me && myRank >= 0 ? (
        <p className="mt-5 rounded-xl border border-rule bg-card px-4 py-3 text-[14px]">
          You&apos;re <b>#{myRank + 1}</b> of {leaders.length}. {myRank > 0 ? "Make a few sharp calls to climb." : "Defend the top spot."}
        </p>
      ) : null}

      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[700px] border-collapse text-left text-[14px]">
          <thead>
            <tr className="border-b border-ink text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">
              <th className="w-12 py-3">#</th>
              <th className="py-3">Trader</th>
              <th className="py-3 text-right">Profit</th>
              <th className="py-3 text-right" title="Proof of Foresight: how underpriced the sides they bought were, over resolved buys">Edge</th>
              <th className="py-3 text-right">Volume</th>
              <th className="py-3 text-right">Trades</th>
              <th className="py-3 text-right">Markets</th>
              <th className="py-3 text-right">Last trade</th>
            </tr>
          </thead>
          <tbody>
            {isLoading
              ? Array.from({ length: 5 }, (_, i) => (
                  <tr key={i} className="border-b border-rule">
                    <td colSpan={8} className="py-3">
                      <div className="skeleton h-5 w-full rounded" />
                    </td>
                  </tr>
                ))
              : leaders.map((l, i) => (
                  <tr key={l.trader} className={cx("border-b border-rule transition-colors hover:bg-ink/[0.03]", l.trader === me && "bg-yes-soft/60")}>
                    <td className="num py-3 font-semibold text-ink-3">{i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}</td>
                    <td className="py-3">
                      <TraderName addr={l.trader} you={l.trader === me} className="font-semibold" />
                      {l.team ? (
                        <span title="The Hunch team's own wallet; not eligible for badges" className="ml-2 rounded-full border border-rule px-2 py-0.5 text-[10px] font-semibold uppercase text-ink-3">
                          Team
                        </span>
                      ) : l.creator ? (
                        <span title="Created markets on Hunch; not eligible for badges" className="ml-2 rounded-full border border-rule px-2 py-0.5 text-[10px] font-semibold uppercase text-ink-3">
                          Creator
                        </span>
                      ) : null}
                      {l.trader === me ? <span className="ml-2 rounded-full bg-ink px-2 py-0.5 text-[10px] font-semibold uppercase text-paper">You</span> : null}
                      {(badgeOf.get(l.trader) ?? []).map((b) => (
                        <span key={b.name} title={`${b.name}: ${b.hint}`} className="ml-1.5 text-[15px]">
                          {b.icon}
                        </span>
                      ))}
                    </td>
                    <td className={cx("num py-3 text-right font-semibold", l.pnl > 0 ? "text-yes" : l.pnl < 0 ? "text-no" : "text-ink-3")}>
                      {l.pnl > 0 ? "+" : l.pnl < 0 ? "−" : ""}
                      {usd(Math.abs(l.pnl))}
                    </td>
                    <td
                      className={cx("num py-3 text-right", !l.foresight?.scored ? "text-ink-3" : l.foresight.edge >= 3 ? "text-yes" : l.foresight.edge <= -3 ? "text-no" : "")}
                      title={l.foresight ? `${l.foresight.label} · ${l.foresight.n} resolved buys · Brier ${l.foresight.brier.toFixed(3)}` : undefined}
                    >
                      {l.foresight?.n ? `${l.foresight.edge > 0 ? "+" : l.foresight.edge < 0 ? "−" : ""}${Math.abs(l.foresight.edge).toFixed(0)}` : "—"}
                    </td>
                    <td className="num py-3 text-right">{usd(l.volume, { compact: true })}</td>
                    <td className="num py-3 text-right">{l.trades}</td>
                    <td className="num py-3 text-right">{l.markets}</td>
                    <td className="num py-3 text-right text-ink-3">{now ? ago(l.lastTs, now) : ""}</td>
                  </tr>
                ))}
          </tbody>
        </table>
        {!isLoading && leaders.length === 0 ? (
          <p className="py-10 text-center text-ink-2">{error ? "Couldn't reach Solana. Try again in a moment." : "No trades yet. Be the first on the board."}</p>
        ) : null}
      </div>
      <p className="mt-4 text-[12px] text-ink-3">Profit includes the 2% trading fee and marks open positions at today&apos;s odds, so it moves as markets move. Creators (wallets that made markets) and the Hunch team&apos;s own wallets are listed but don&apos;t win badges. Edge is Proof of Foresight: how many points underpriced the sides they bought turned out to be, over buys in resolved markets (grey until 3). Updates every 20 seconds.</p>
    </div>
  );
}
