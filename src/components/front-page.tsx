"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useLeaders, useMarkets } from "@/lib/client/api";
import { CATEGORIES } from "@/lib/meta";
import { cents, questionOf, usd, type MarketSummary } from "@/lib/market";
import { Phi } from "@/lib/pm-math";
import { Delta, MarketCard } from "./market-card";
import { MarketSearch, jumpFor, matches } from "./market-search";
import { Countdown, OddsBar, Sparkline, StatusPill, Tween, cx } from "./ui";

type Sort = "trending" | "new" | "closing" | "settled";

export function FrontPage({ initial }: { initial: MarketSummary[] }) {
  const { data } = useMarkets(initial);
  const markets = useMemo(() => data ?? [], [data]);
  const [cat, setCat] = useState<string>("All");
  const [sort, setSort] = useState<Sort>("trending");
  const [query, setQuery] = useState("");
  const jump = jumpFor(query, markets);
  const searching = !!query.trim() && !jump;

  const open = markets.filter((m) => m.status === "open");
  const lead = [...open].sort((a, b) => b.volume - a.volume || b.trades - a.trades || b.startTs - a.startTs)[0];
  const seconds = [...open].filter((m) => m !== lead).sort((a, b) => b.volume - a.volume || b.startTs - a.startTs).slice(0, 2);

  const rank = (m: MarketSummary) => (m.status === "open" ? 0 : m.status === "awaiting" ? 1 : 2);
  const grid = markets
    .filter((m) => cat === "All" || m.meta?.category === cat)
    .filter((m) => (sort === "settled" ? m.status === "resolved" : true))
    .filter((m) => !searching || matches(m, query))
    .sort((a, b) => {
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      if (sort === "new") return b.startTs - a.startTs;
      if (sort === "closing") return a.endTs - b.endTs;
      return b.volume - a.volume || b.trades - a.trades || b.startTs - a.startTs;
    });
  const cats = ["All", ...CATEGORIES.filter((c) => markets.some((m) => m.meta?.category === c))];

  if (markets.length === 0) return <EmptyFront />;

  return (
    <div className="pt-6">
      <Hero markets={markets} />
      {lead ? (
        <section className="grid gap-8 border-b border-ink pb-8 lg:grid-cols-[1.55fr_1fr]">
          <LeadStory m={lead} />
          <div className="flex flex-col gap-6 lg:border-l lg:border-rule lg:pl-8">
            {seconds.map((m) => (
              <SecondStory key={m.id} m={m} />
            ))}
            <HowBox settled={markets.find((m) => m.status === "resolved")} />
          </div>
        </section>
      ) : null}

      <section id="markets" className="scroll-mt-6 pt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-serif text-[36px] leading-none">All markets</h2>
          <div className="flex items-center gap-1 rounded-full border border-ink/15 bg-card p-1 text-[13px]">
            {(["trending", "new", "closing", "settled"] as Sort[]).map((s) => (
              <button key={s} onClick={() => setSort(s)} className={cx("rounded-full px-3 py-1 font-medium capitalize transition-colors", sort === s ? "bg-ink text-paper" : "text-ink-2 hover:text-ink")}>
                {s === "closing" ? "Closing soon" : s}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-5">
          <MarketSearch value={query} onChange={setQuery} jump={jump} count={grid.length} />
        </div>
        {cats.length > 2 ? (
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {cats.map((c) => (
              <button key={c} onClick={() => setCat(c)} className={cx("whitespace-nowrap rounded-full border px-3 py-1 text-[13px] transition-colors", cat === c ? "border-ink bg-ink text-paper" : "border-ink/20 text-ink-2 hover:border-ink")}>
                {c}
              </button>
            ))}
          </div>
        ) : null}
        {searching && grid.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-ink/30 px-6 py-12 text-center">
            <p className="font-serif text-[26px] leading-tight">No market on that yet.</p>
            <p className="mt-2 text-[14px] text-ink-2">
              {cat !== "All" || sort === "settled" ? "Try clearing the filters, or make it yourself." : "Be the first to call it."}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {cat !== "All" || sort === "settled" ? (
                <button onClick={() => { setCat("All"); setSort("trending"); }} className="inline-flex h-10 items-center rounded-full border border-ink/20 px-5 text-[14px] font-semibold hover:border-ink">
                  Clear filters
                </button>
              ) : null}
              <Link href={`/create?q=${encodeURIComponent(query.trim())}`} className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-[14px] font-semibold text-paper">
                Create &ldquo;{query.trim().length > 32 ? query.trim().slice(0, 32) + "…" : query.trim()}&rdquo; →
              </Link>
            </div>
          </div>
        ) : null}
        <div className={cx("mt-6 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3", searching && grid.length === 0 && "hidden")}>
          {grid.map((m, i) => (
            <MarketCard key={m.id} m={m} index={i} />
          ))}
          <Link href={searching ? `/create?q=${encodeURIComponent(query.trim())}` : "/create"} className="flex min-h-[260px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-ink/30 text-center transition-colors hover:border-ink hover:bg-card">
            <span className="font-serif text-[40px] leading-none">+</span>
            <span className="font-serif text-[24px]">Got a hunch?</span>
            <span className="text-[13px] text-ink-3">Make it a market in 30 seconds.</span>
          </Link>
        </div>
      </section>
    </div>
  );
}

function LeadStory({ m }: { m: MarketSummary }) {
  const q = questionOf(m);
  return (
    <article className="animate-rise">
      <div className="flex items-center gap-3">
        <p className="kicker">Lead market · {m.meta?.category ?? "Market"}</p>
        <StatusPill status={m.status} />
      </div>
      <Link href={`/m/${m.id}`} className="group block">
        <h2 className="mt-3 text-balance font-serif text-[44px] leading-[1.0] tracking-[-0.02em] decoration-2 underline-offset-[8px] group-hover:underline sm:text-[64px]">{q}</h2>
      </Link>
      {m.meta?.rules ? <p className="mt-4 max-w-[60ch] text-[15px] leading-relaxed text-ink-2">{m.meta.rules}</p> : null}
      <div className="mt-6 flex flex-wrap items-end gap-x-10 gap-y-4">
        <div>
          <p className="font-serif text-[96px] leading-[0.82] tracking-[-0.04em]">
            <Tween value={m.price * 100} format={(v) => `${Math.round(v)}%`} className={m.price >= 0.5 ? "text-yes" : "text-no"} />
          </p>
          <div className="mt-2 flex items-center gap-3">
            <span className="font-serif text-[18px] italic text-ink-2">chance of yes</span>
            <Delta now={m.price} before={m.price24h} />
          </div>
        </div>
        <Sparkline points={m.spark} width={300} height={96} strokeWidth={2} className="max-w-full" />
      </div>
      <OddsBar price={m.price} className="mt-6" height={8} />
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Link href={`/m/${m.id}?side=yes`} className="inline-flex h-12 items-center gap-3 rounded-full bg-yes px-6 font-semibold text-on-solid">
          Buy YES <span className="num opacity-80">{cents(m.price)}</span>
        </Link>
        <Link href={`/m/${m.id}?side=no`} className="inline-flex h-12 items-center gap-3 rounded-full bg-no px-6 font-semibold text-on-solid">
          Buy NO <span className="num opacity-80">{cents(1 - m.price)}</span>
        </Link>
        <span className="num ml-auto text-[13px] text-ink-3">
          {usd(m.volume, { compact: true })} traded · <Countdown endTs={m.endTs} /> left
        </span>
      </div>
    </article>
  );
}

function SecondStory({ m }: { m: MarketSummary }) {
  return (
    <article className="group relative border-b border-rule pb-6">
      <p className="kicker">{m.meta?.category ?? "Market"}</p>
      <Link href={`/m/${m.id}`}>
        <h3 className="mt-2 font-serif text-[28px] leading-[1.05] decoration-1 underline-offset-[5px] group-hover:underline">{questionOf(m)}</h3>
        <span className="absolute inset-0" aria-hidden />
      </Link>
      <div className="mt-3 flex items-center justify-between">
        <span className={cx("font-serif text-[40px] leading-none", m.price >= 0.5 ? "text-yes" : "text-no")}>
          <Tween value={m.price * 100} format={(v) => `${Math.round(v)}%`} />
        </span>
        <Sparkline points={m.spark} width={140} height={44} />
      </div>
      <OddsBar price={m.price} className="mt-3" />
    </article>
  );
}

function HowBox({ settled }: { settled?: MarketSummary }) {
  return (
    <div className="ink-panel rounded-2xl bg-ink p-5 text-paper">
      <p className="kicker text-paper/60">How Hunch works</p>
      <ol className="mt-3 space-y-3 text-[14px] leading-snug">
        {[
          ["Ask", "Any yes/no question. Seed the pool, set the odds."],
          ["Share", "Your market is a Blink: paste the link on X and it becomes a trade button."],
          ["Trade anywhere", "Priced by the pm-AMM: liquidity tightens toward the deadline, so odds stay sharp."],
        ].map(([t, d], i) => (
          <li key={t} className="flex gap-3">
            <span className="font-serif text-[24px] leading-none text-mark">{i + 1}</span>
            <span>
              <span className="font-semibold">{t}.</span> <span className="text-paper/75">{d}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Link href="/create" className="inline-flex h-10 items-center rounded-full bg-paper px-4 text-[14px] font-semibold text-ink hover:bg-mark">
          Create a market →
        </Link>
        {settled ? (
          <Link href={`/m/${settled.id}`} className="text-[13px] font-semibold text-paper/75 underline-offset-4 hover:text-paper hover:underline">
            See one settle: resolved {settled.winningSide === 1 ? "YES" : "NO"}, paid out →
          </Link>
        ) : null}
      </div>
    </div>
  );
}

function EmptyFront() {
  const pts = Array.from({ length: 81 }, (_, i) => {
    const z = -3 + (6 * i) / 80;
    return `${i ? "L" : "M"}${(i * 7.5).toFixed(1)} ${(200 - Phi(z) * 180).toFixed(1)}`;
  }).join(" ");
  return (
    <section className="grid items-center gap-10 py-12 lg:grid-cols-[1.2fr_1fr]">
      <div>
        <p className="kicker">Extra! Extra!</p>
        <h1 className="mt-3 text-balance font-serif text-[56px] leading-[0.95] tracking-[-0.02em] sm:text-[80px]">
          The front page is <span className="italic text-yes">empty</span>. Your hunch could lead it.
        </h1>
        <p className="mt-5 max-w-[52ch] text-[16px] leading-relaxed text-ink-2">Ask a yes/no question, seed it with test USDC, and share it: the link unfurls as a Blink anyone can trade from their feed.</p>
        <div className="mt-6 flex gap-3">
          <Link href="/create" className="inline-flex h-12 items-center rounded-full bg-ink px-6 font-semibold text-paper">
            Create the first market
          </Link>
          <Link href="/how" className="inline-flex h-12 items-center rounded-full border border-ink px-6 font-semibold hover:bg-card">
            How it works
          </Link>
        </div>
      </div>
      <svg viewBox="0 0 600 220" className="w-full" aria-hidden>
        <line x1="0" x2="600" y1="110" y2="110" stroke="var(--color-rule)" strokeDasharray="3 5" />
        <path d={pts} fill="none" stroke="var(--color-ink)" strokeWidth="3" />
        <circle cx="372" cy={200 - Phi(-3 + 6 * (372 / 600)) * 180} r="9" fill="var(--color-yes)" />
      </svg>
    </section>
  );
}

/** First thing a visitor from X sees: what this is, proof people use it, one tap to play. */
function Hero({ markets }: { markets: MarketSummary[] }) {
  const { data: leaders } = useLeaders();
  const volume = markets.reduce((s, m) => s + m.volume, 0);
  const trades = markets.reduce((s, m) => s + m.trades, 0);
  const stats: [string, string][] = [
    ["Markets", String(markets.length)],
    ["Trades", String(trades)],
    ["Traders", leaders ? String(leaders.length) : "…"],
    ["Volume", usd(volume, { compact: true })],
  ];
  return (
    <section className="ink-panel relative mb-8 overflow-hidden rounded-[28px] bg-ink px-6 py-8 text-paper sm:px-10 sm:py-10">
      <div className="pointer-events-none absolute -left-24 -top-24 size-72 rounded-full bg-yes opacity-25 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-28 right-10 size-72 rounded-full bg-no opacity-20 blur-3xl" aria-hidden />
      <div className="relative grid items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-paper/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-paper/70">
            <span className="size-1.5 animate-pulse-dot rounded-full bg-yes" /> Live on Solana devnet
          </p>
          <h1 className="mt-4 text-balance font-serif text-[44px] leading-[0.95] tracking-[-0.02em] sm:text-[64px]">
            Every take is a market. <span className="italic text-paper/70">Trade it from the post.</span>
          </h1>
          <p className="mt-4 max-w-[520px] text-[15px] leading-relaxed text-paper/70 sm:text-[16px]">
            Turn any yes/no question into a prediction market and a Blink. Swipe to bet, dare your friends, climb the leaderboard. No wallet needed: you get $1,000 in test money.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/play" className="inline-flex h-12 items-center gap-2 rounded-full bg-paper px-6 text-[15px] font-semibold text-ink transition-transform hover:-translate-y-0.5">
              Play in 30 seconds →
            </Link>
            <Link href="/create" className="inline-flex h-12 items-center rounded-full border border-paper/25 px-6 text-[15px] font-semibold text-paper transition-colors hover:border-paper/60">
              Create a market
            </Link>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-3">
          {stats.map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-paper/10 bg-paper/[0.04] p-4 backdrop-blur">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-paper/55">{k}</dt>
              <dd className="num mt-1 text-[30px] font-semibold leading-none tracking-[-0.02em]">{v}</dd>
            </div>
          ))}
          <Link href="/leaders" className="col-span-2 flex items-center justify-between rounded-2xl border border-paper/10 bg-paper/[0.04] px-4 py-3 text-[13px] font-semibold text-paper/80 transition-colors hover:text-paper">
            <span>🏆 See who&apos;s winning</span>
            <span>Leaderboard →</span>
          </Link>
        </dl>
      </div>
    </section>
  );
}
