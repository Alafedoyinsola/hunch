"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useNow } from "@/lib/client/use-now";
import { MEMO_PREFIX, PROGRAM_ID, REGISTRY, TAPE, explorerAccount } from "@/lib/config";
import { lEffective, lZeroForDeposit, quoteBuy, reservesFromPrice, type CurveState } from "@/lib/pm-math";
import { PhiCurve } from "./phi-curve";
import { cx } from "./ui";

const WEEK = 7 * 86400;
const POOL = 1000; // $ seeded at open, 50%
// Time-left stops, from a week down to five minutes (log-spaced feel).
const STOPS = [WEEK, 3 * 86400, 86400, 6 * 3600, 3600, 15 * 60, 5 * 60];

function label(secs: number): string {
  if (secs >= 86400) return `${Math.round(secs / 86400)} day${secs >= 2 * 86400 ? "s" : ""}`;
  if (secs >= 3600) return `${Math.round(secs / 3600)} hour${secs >= 7200 ? "s" : ""}`;
  return `${Math.round(secs / 60)} min`;
}

/** A $1,000 pool opened at 50% for a week, observed `tau` seconds before close. */
function poolAt(now: number, tau: number): CurveState {
  const lZero = lZeroForDeposit(POOL * 1e6, 0.5, WEEK);
  const { x, y } = reservesFromPrice(0.5, lEffective(lZero, tau));
  return { reserveYes: x, reserveNo: y, lZero, endTs: now + tau, lastAccrualTs: now, hasLiquidity: true, resolved: false };
}

function oddsAfter(now: number, tau: number, dollars: number): number {
  try {
    return quoteBuy(poolAt(now, tau), "yes", dollars * 1e6, now).priceAfter;
  } catch {
    return 0.5;
  }
}

export function HowScreen() {
  const now = useNow(60_000);
  const [stop, setStop] = useState(2);
  const [dollars, setDollars] = useState(100);
  const tau = STOPS[stop];
  const t = Math.floor(now);

  const state = useMemo(() => (t ? poolAt(t, tau) : null), [t, tau]);
  const after = t ? oddsAfter(t, tau, dollars) : 0.5;
  const atOpen = t ? oddsAfter(t, WEEK, dollars) : 0.5;

  // Odds after the same trade, across the whole life of the market.
  const series = useMemo(() => {
    if (!t) return [];
    const n = 48;
    return Array.from({ length: n + 1 }, (_, i) => {
      const lg = Math.log(WEEK) + ((Math.log(300) - Math.log(WEEK)) * i) / n;
      const s = Math.exp(lg);
      return { s, p: oddsAfter(t, s, dollars) };
    });
  }, [t, dollars]);

  return (
    <div className="pb-16">
      <header className="grid gap-8 border-b border-ink pt-8 pb-10 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <p className="kicker">How it works</p>
          <h1 className="mt-3 text-balance font-serif text-[52px] leading-[0.95] tracking-[-0.02em] sm:text-[76px]">
            Every take is a market. <span className="italic">Every market is a link.</span>
          </h1>
        </div>
        <div className="self-end text-[16px] leading-relaxed text-ink-2">
          <p>
            Hunch turns a yes/no question into a prediction market on Solana, and the market into a <b className="text-ink">Blink</b>: a link that unfurls into trade buttons wherever it&apos;s posted. Prices come from Paradigm&apos;s <b className="text-ink">pm-AMM</b>, an automated market maker designed for
            outcomes that expire.
          </p>
        </div>
      </header>

      {/* 1 · Three steps */}
      <section className="grid gap-px border-b border-rule bg-rule md:grid-cols-3">
        {[
          ["Ask", "Write the question and the rules, pick opening odds and a deadline, and seed the pool with test USDC. One transaction creates the market and its liquidity."],
          ["Share", "Post the link. On X (and any Blink client) it unfolds into live odds and YES/NO buttons. Anyone with a Solana wallet can trade without leaving the feed."],
          ["Settle", "When trading closes, the creator resolves it by the published rules. Winning shares redeem for $1.00 each; the creator keeps 1% of all volume."],
        ].map(([h, b], i) => (
          <div key={h} className="bg-paper p-6">
            <span className="font-serif text-[56px] leading-none text-ink-3/40">{i + 1}</span>
            <h3 className="mt-2 font-serif text-[30px] leading-none">{h}</h3>
            <p className="mt-3 text-[14px] leading-relaxed text-ink-2">{b}</p>
          </div>
        ))}
      </section>

      {/* 2 · The pm-AMM, interactive */}
      <section className="grid gap-10 border-b border-rule py-12 lg:grid-cols-[1fr_1.25fr]">
        <div>
          <p className="kicker">The market maker</p>
          <h2 className="mt-2 font-serif text-[40px] leading-[1.0]">Liquidity that knows a deadline is coming.</h2>
          <div className="mt-4 space-y-3 text-[15px] leading-relaxed text-ink-2">
            <p>
              Ordinary AMMs treat a prediction market like any token pair. But an outcome share converges to exactly $0 or $1 at expiry, so the closer the deadline, the more one trade should be able to move the odds, and the more a
              passive LP stands to lose to informed traders.
            </p>
            <p>
              The pm-AMM prices YES as <span className="num rounded bg-paper-2 px-1.5 py-0.5 text-[13px]">P = Φ((y − x) / L)</span>, where Φ is the normal CDF, and shrinks its effective liquidity as{" "}
              <span className="num rounded bg-paper-2 px-1.5 py-0.5 text-[13px]">L = L₀ √(T − t)</span>. That keeps the LP&apos;s expected loss rate constant over the market&apos;s whole life (uniform LVR), so pools stay worth seeding all the way to close.
            </p>
            <p className="text-ink-3">Drag the clock. Same pool, same trade; only the time left changes.</p>
          </div>
        </div>

        <div className="rounded-3xl border border-ink bg-card p-5 shadow-[5px_5px_0_0_var(--color-ink)]">
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block">
              <span className="kicker">Time left · {label(tau)}</span>
              <input type="range" min={0} max={STOPS.length - 1} value={stop} onChange={(e) => setStop(Number(e.target.value))} className="mt-3 w-full accent-[var(--color-ink)]" aria-label="Time left before close" />
              <span className="mt-1 flex justify-between text-[11px] text-ink-3">
                <span>1 week</span>
                <span>5 min</span>
              </span>
            </label>
            <div>
              <span className="kicker">Buy YES with</span>
              <div className="mt-2 flex gap-1.5">
                {[10, 100, 500].map((d) => (
                  <button key={d} onClick={() => setDollars(d)} className={cx("num h-9 flex-1 rounded-full border text-[13px] font-semibold transition-colors", dollars === d ? "border-ink bg-ink text-paper" : "border-ink/20 hover:border-ink")}>
                    ${d}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl bg-paper-2/60 px-2 pt-2">
            {state ? <PhiCurve state={state} startTs={state.endTs - WEEK} previewPrice={after} side="yes" /> : <div className="skeleton aspect-[600/260] w-full" />}
          </div>

          <div className="mt-4 grid grid-cols-3 divide-x divide-rule rounded-2xl border border-rule text-center">
            <Readout k="Odds after trade" v={`${(after * 100).toFixed(1)}%`} tone="yes" />
            <Readout k={`Same $${dollars} at open`} v={`${(atOpen * 100).toFixed(1)}%`} />
            <Readout k="Pool value now" v={`$${Math.round(POOL * Math.sqrt(tau / WEEK))}`} />
          </div>

          <ImpactChart series={series} tau={tau} />
          <p className="mt-2 text-[12px] text-ink-3">
            A ${POOL.toLocaleString()} pool opened at 50% for one week. Numbers come from the same TypeScript port of the on-chain math the app uses to quote every trade, which matches the program to the micro-unit.
          </p>
        </div>
      </section>

      {/* 3 · Architecture */}
      <section className="border-b border-rule py-12">
        <p className="kicker">Under the hood</p>
        <h2 className="mt-2 max-w-[24ch] font-serif text-[40px] leading-[1.0]">One link, one transaction, no database.</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-5">
          {[
            ["Post", "A market URL is pasted on X. The Blink client finds /actions.json and maps the page to its Action."],
            ["Unfurl", "GET returns the card: question, live odds image, and buttons. Prices are read straight from the market account."],
            ["Trade", "Tap YES · $5. POST quotes the pm-AMM, adds a 3% slippage guard and token accounts, and returns a transaction."],
            ["Settle", "The wallet signs; the pm-AMM program mints shares and moves the price. Fees split 1% to the creator, 1% to the DAO."],
            ["Index", "Hunch transactions carry read-only tag accounts, so the front page, charts and live tape are rebuilt from chain history alone."],
          ].map(([h, b], i) => (
            <li key={h} className="relative rounded-2xl border border-ink/15 bg-card p-4">
              <span className="num text-[11px] font-semibold text-ink-3">0{i + 1}</span>
              <h3 className="mt-1 font-serif text-[24px] leading-none">{h}</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{b}</p>
              {i < 4 ? (
                <span className="absolute -right-3 top-1/2 z-10 hidden size-6 -translate-y-1/2 place-items-center rounded-full border border-ink bg-paper text-[12px] md:grid" aria-hidden>
                  →
                </span>
              ) : null}
            </li>
          ))}
        </ol>

        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          <Spec title="Discovery without a server">
            Every Hunch create transaction references the registry address <Addr a={REGISTRY.toBase58()} /> and every trade references the tape <Addr a={TAPE.toBase58()} />, as extra read-only accounts on the compute-budget instruction. Asking Solana for
            those addresses&apos; signatures lists every Hunch market and trade, from any app.
          </Spec>
          <Spec title="Metadata in the memo">
            The full question, rules, source and category ride in a Memo inside the creation transaction (<code className="num text-[12px]">{MEMO_PREFIX}…</code>). The whole transaction is budgeted to fit Solana&apos;s 1,232-byte
            packet, which is why the create form counts bytes.
          </Spec>
          <Spec title="Same path for app and Blink">
            The trade panel on this site calls the very Action endpoints the Blinks use, then signs and confirms. One code path, tested once, whether you trade here, on X, or on dial.to. Market program:{" "}
            <Addr a={PROGRAM_ID.toBase58()} />.
          </Spec>
        </div>
      </section>

      {/* 4 · Honest fine print */}
      <section className="grid gap-10 py-12 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <p className="kicker">Fine print</p>
          <h2 className="mt-2 font-serif text-[40px] leading-[1.0]">What to trust, and what not to.</h2>
        </div>
        <dl className="divide-y divide-rule border-y border-rule">
          {[
            ["Who resolves a market?", "Its creator, after trading closes, by the rules published on-chain at creation. Hunch shows each creator's markets and their rules so traders can judge them; an oracle or dispute window is the obvious next step."],
            ["Is this real money?", "No. Hunch runs on Solana devnet with test USDC from the pm-AMM faucet. Get some free from your wallet menu."],
            ["What does it cost?", "A 2% fee on the USDC side of each trade: half to the market's creator, half to the pm-AMM DAO. Network fees are a fraction of a cent."],
            ["Can I lose more than I put in?", "No. A share costs its price and pays $1 or $0. LPs can lose part of their seed to traders, which is what the trading fees compensate."],
          ].map(([q, a]) => (
            <div key={q} className="grid gap-1 py-4 sm:grid-cols-[220px_1fr] sm:gap-6">
              <dt className="font-semibold">{q}</dt>
              <dd className="text-[14px] leading-relaxed text-ink-2">{a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-ink p-8 text-paper">
        <p className="font-serif text-[34px] leading-tight">Seen enough? Make your call.</p>
        <div className="flex gap-2">
          <Link href="/create" className="inline-flex h-12 items-center rounded-full bg-paper px-6 font-semibold text-ink hover:bg-mark">
            Create a market
          </Link>
          <Link href="/" className="inline-flex h-12 items-center rounded-full border border-paper/40 px-6 font-semibold hover:bg-paper/10">
            Browse markets
          </Link>
        </div>
      </div>
    </div>
  );
}

function Readout({ k, v, tone }: { k: string; v: string; tone?: "yes" }) {
  return (
    <div className="px-2 py-3">
      <p className={cx("num text-[20px] font-semibold", tone === "yes" && "text-yes")}>{v}</p>
      <p className="text-[11px] text-ink-3">{k}</p>
    </div>
  );
}

/** Odds after the same trade, as the deadline approaches (log time axis). */
function ImpactChart({ series, tau }: { series: { s: number; p: number }[]; tau: number }) {
  const W = 560;
  const H = 120;
  const P = { l: 34, r: 8, t: 10, b: 22 };
  if (!series.length) return <div className="skeleton mt-4 h-[120px] w-full" />;
  const lo = Math.log(300);
  const hi = Math.log(WEEK);
  const X = (s: number) => P.l + ((hi - Math.log(s)) / (hi - lo)) * (W - P.l - P.r);
  const top = Math.max(0.6, ...series.map((d) => d.p));
  const Y = (p: number) => P.t + (1 - (p - 0.5) / (top - 0.5)) * (H - P.t - P.b);
  const d = series.map((pt, i) => `${i ? "L" : "M"}${X(pt.s).toFixed(1)} ${Y(pt.p).toFixed(1)}`).join(" ");
  const cur = series.reduce((a, b) => (Math.abs(Math.log(b.s / tau)) < Math.abs(Math.log(a.s / tau)) ? b : a));
  return (
    <figure className="mt-5">
      <figcaption className="kicker">Odds after the trade, by time left</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label="Odds after the same trade rise as the deadline approaches">
        {[0.5, (0.5 + top) / 2, top].map((p) => (
          <g key={p}>
            <line x1={P.l} x2={W - P.r} y1={Y(p)} y2={Y(p)} stroke="var(--color-rule)" strokeDasharray="2 4" />
            <text x={P.l - 6} y={Y(p) + 3} textAnchor="end" className="num fill-[var(--color-ink-3)] text-[10px]">
              {Math.round(p * 100)}%
            </text>
          </g>
        ))}
        {[
          [WEEK, "1w"],
          [86400, "1d"],
          [3600, "1h"],
          [300, "5m"],
        ].map(([s, l]) => (
          <text key={l} x={X(s as number)} y={H - 6} textAnchor="middle" className="num fill-[var(--color-ink-3)] text-[10px]">
            {l}
          </text>
        ))}
        <path d={d} fill="none" stroke="var(--color-ink)" strokeWidth="2" />
        <line x1={X(cur.s)} x2={X(cur.s)} y1={P.t} y2={H - P.b} stroke="var(--color-yes)" strokeWidth="1" />
        <circle cx={X(cur.s)} cy={Y(cur.p)} r="5" fill="var(--color-yes)" stroke="var(--color-paper)" strokeWidth="2" />
      </svg>
    </figure>
  );
}

function Spec({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-t-2 border-ink pt-3">
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-2">{children}</p>
    </div>
  );
}

function Addr({ a }: { a: string }) {
  return (
    <a href={explorerAccount(a)} target="_blank" rel="noreferrer" className="num link-underline text-[12px] text-ink">
      {a.slice(0, 4)}…{a.slice(-4)}
    </a>
  );
}
