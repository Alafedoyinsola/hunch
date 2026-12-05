"use client";

import Link from "next/link";
import { useState } from "react";
import { useNames, useProfile } from "@/lib/client/api";
import { useHunchWallet } from "@/lib/client/wallet";
import { useNow } from "@/lib/client/use-now";
import { useToast } from "@/lib/client/toast";
import { explorerAccount, explorerTx, siteUrl } from "@/lib/config";
import { ago, cents, questionOf, shares, shortAddr, usd } from "@/lib/market";
import type { BadgeName } from "@/lib/server/chain";
import { MarketCard } from "./market-card";
import { Avatar } from "./wallet";
import { cx } from "./ui";
import { UsernameEditor } from "./username-editor";

const BADGE: Record<BadgeName, { icon: string; hint: string }> = {
  Sharp: { icon: "🎯", hint: "Best profit on Hunch" },
  Degen: { icon: "🔥", hint: "Most trades" },
  Whale: { icon: "🐋", hint: "Biggest volume" },
  Contrarian: { icon: "🧠", hint: "Most buys under 30¢" },
};

type Tab = "trades" | "positions" | "markets" | "takes";

export function ProfileScreen({ address }: { address: string }) {
  const { data: p, isLoading, error } = useProfile(address);
  const wallet = useHunchWallet();
  const toast = useToast();
  const now = useNow(30_000);
  const [tab, setTab] = useState<Tab>("trades");
  const [editing, setEditing] = useState(false);
  const { data: names } = useNames();
  const username = names?.[address] ?? null;
  const mine = wallet.publicKey?.toBase58() === address;
  const link = `${siteUrl()}/u/${username ?? address}`;
  const s = p?.stats;
  const shareText = s
    ? `My record on Hunch: ${s.trades} trades across ${s.markets} markets${p?.rank ? `, #${p.rank} on the leaderboard` : ""}. Think you can call it better? 👇`
    : "Check out my prediction-market record on Hunch 👇";

  if (error) return <p className="py-20 text-center text-ink-2">Couldn&apos;t load this profile. Try again in a moment.</p>;

  const tabs: [Tab, string, number][] = [
    ["trades", "Trades", p?.trades.length ?? 0],
    ["positions", "Positions", p?.positions.length ?? 0],
    ["markets", "Markets created", p?.created.length ?? 0],
    ["takes", "Opinions", p?.comments.length ?? 0],
  ];

  return (
    <div className="pb-16 pt-8 sm:pt-10">
      <section className="ink-panel relative overflow-hidden rounded-[28px] bg-ink px-6 py-7 text-paper sm:px-10 sm:py-9">
        <div className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-yes opacity-20 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-5">
          <Avatar seed={address} size={72} />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-paper/60">{mine ? "Your profile" : "Trader"}</p>
            <div className="mt-1 flex min-w-0 flex-wrap items-baseline gap-x-3">
              <h1 className={cx("truncate text-[30px] font-semibold tracking-[-0.02em] sm:text-[38px]", !username && "num")}>{username ? `@${username}` : shortAddr(address)}</h1>
              {username ? <span className="num text-[13px] text-paper/50">{shortAddr(address)}</span> : null}
              {mine && !editing ? (
                <button onClick={() => setEditing(true)} className="text-[13px] font-semibold text-paper/70 underline underline-offset-2 hover:text-paper">
                  {username ? "Change username" : "Set a username"}
                </button>
              ) : null}
            </div>
            {mine && editing ? <UsernameEditor current={username} me={address} onDone={() => setEditing(false)} /> : null}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {p?.rank ? <span className="rounded-full bg-paper px-2.5 py-0.5 text-[12px] font-bold text-ink">#{p.rank} of {p.ranked}</span> : null}
              {s?.team ? <span className="rounded-full border border-paper/25 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-paper/75">Team</span> : s?.creator ? <span className="rounded-full border border-paper/25 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-paper/75">Creator</span> : null}
              {p?.badges.map((b) => (
                <span key={b} title={BADGE[b].hint} className="rounded-full bg-paper/10 px-2.5 py-0.5 text-[12px] font-semibold">
                  {BADGE[b].icon} {b}
                </span>
              ))}
              <a href={explorerAccount(address)} target="_blank" rel="noopener noreferrer" className="text-[12px] font-semibold text-paper/60 hover:text-paper">
                Explorer ↗
              </a>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                void navigator.clipboard.writeText(link);
                toast.push({ kind: "info", title: "Profile link copied" });
              }}
              className="inline-flex h-10 items-center rounded-full border border-paper/25 px-4 text-[13px] font-semibold hover:border-paper/60"
            >
              Copy link
            </button>
            <a
              href={`https://x.com/intent/post?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(link)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center rounded-full bg-paper px-4 text-[13px] font-semibold text-ink"
            >
              Share
            </a>
          </div>
        </div>
        <dl className="relative mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              ["Profit", s ? `${s.pnl > 0 ? "+" : s.pnl < 0 ? "−" : ""}${usd(Math.abs(s.pnl))}` : "—", s ? (s.pnl > 0 ? "text-yes" : s.pnl < 0 ? "text-no" : "") : ""],
              ["Volume", s ? usd(s.volume, { compact: true }) : "—", ""],
              ["Trades", s ? String(s.trades) : "0", ""],
              ["Markets traded", String(s?.markets ?? 0), ""],
            ] as const
          ).map(([k, v, c]) => (
            <div key={k} className="rounded-2xl border border-paper/10 bg-paper/[0.04] p-4">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-paper/55">{k}</dt>
              <dd className={cx("num mt-1 text-[26px] font-semibold leading-none", c)}>{isLoading ? "…" : v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mt-8 flex gap-1 overflow-x-auto border-b border-rule text-[14px] font-semibold [scrollbar-width:none]" role="tablist">
        {tabs.map(([k, label, n]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cx("-mb-px whitespace-nowrap border-b-2 px-2 pb-2.5 transition-colors", tab === k ? "border-ink text-ink" : "border-transparent text-ink-3 hover:text-ink")}
          >
            {label} <span className="num text-ink-3">{n}</span>
          </button>
        ))}
      </div>

      <div className="pt-4">
        {isLoading || !p ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-14 w-full rounded-xl" />
            ))}
          </div>
        ) : tab === "trades" ? (
          p.trades.length ? (
            <ul className="divide-y divide-rule">
              {p.trades.map((t) => (
                <li key={t.sig} className="flex items-center gap-3 py-3 text-[14px]">
                  <span className={cx("num w-28 shrink-0 font-semibold", t.kind === "claim" ? "text-ink" : t.side === "yes" ? "text-yes" : "text-no")}>
                    {t.kind === "claim" ? "Claimed" : t.kind === "buy" ? "▲ Bought" : t.kind === "sell" ? "▼ Sold" : t.kind} {t.side?.toUpperCase()}
                  </span>
                  <Link href={`/m/${t.marketId}`} className="min-w-0 flex-1 truncate font-serif text-[17px] hover:underline">
                    {t.question}
                  </Link>
                  <span className="num shrink-0 font-semibold">{usd(t.usdc)}</span>
                  <a href={explorerTx(t.sig)} target="_blank" rel="noopener noreferrer" className="num hidden w-20 shrink-0 text-right text-[12px] text-ink-3 hover:text-ink sm:block">
                    {now ? ago(t.ts, now) : ""} ↗
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <Empty mine={mine} what="trades" />
          )
        ) : tab === "positions" ? (
          p.positions.length ? (
            <ul className="divide-y divide-rule">
              {p.positions.map((pos) => (
                <li key={pos.market.id + pos.side} className="flex items-center gap-3 py-3 text-[14px]">
                  <span className={cx("num w-16 shrink-0 font-semibold", pos.side === "yes" ? "text-yes" : "text-no")}>{pos.side.toUpperCase()}</span>
                  <Link href={`/m/${pos.market.id}`} className="min-w-0 flex-1 truncate font-serif text-[17px] hover:underline">
                    {questionOf(pos.market)}
                  </Link>
                  <span className="num shrink-0 text-ink-2">
                    {shares(pos.shares)} @ {cents(pos.side === "yes" ? pos.market.price : 1 - pos.market.price)}
                  </span>
                  <span className="num w-20 shrink-0 text-right font-semibold">{usd(pos.value)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty mine={mine} what="open positions" />
          )
        ) : tab === "markets" ? (
          p.created.length ? (
            <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {p.created.map((m, i) => (
                <MarketCard key={m.id} m={m} index={i} />
              ))}
            </div>
          ) : (
            <Empty mine={mine} what="markets" cta={{ href: "/create", label: "Create a market" }} />
          )
        ) : p.comments.length ? (
          <ul className="divide-y divide-rule">
            {p.comments.map((c) => (
              <li key={c.sig} className="py-4">
                <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
                  {c.side ? <span className={cx("rounded-full px-2 py-0.5 text-[10px] font-bold uppercase", c.side === "yes" ? "bg-yes-soft text-yes-deep" : "bg-no-soft text-no-deep")}>{c.side} holder</span> : null}
                  <Link href={`/m/${c.marketId}`} className="truncate font-semibold text-ink-2 hover:text-ink">
                    on {c.question}
                  </Link>
                  <span>{now ? ago(c.ts, now) : ""}</span>
                </div>
                <p className="mt-1 font-serif text-[19px] leading-snug">{c.text}</p>
              </li>
            ))}
          </ul>
        ) : (
          <Empty mine={mine} what="opinions" />
        )}
      </div>
    </div>
  );
}

function Empty({ mine, what, cta }: { mine: boolean; what: string; cta?: { href: string; label: string } }) {
  const c = cta ?? { href: "/play", label: "Swipe to make a call" };
  return (
    <div className="py-12 text-center">
      <p className="text-[15px] text-ink-2">{mine ? `You have no ${what} yet.` : `No ${what} yet.`}</p>
      {mine ? (
        <Link href={c.href} className="mt-4 inline-flex h-10 items-center rounded-full bg-ink px-5 text-[14px] font-semibold text-paper">
          {c.label} →
        </Link>
      ) : null}
    </div>
  );
}
