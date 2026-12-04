"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { useAction } from "@/lib/client/action";
import { useMarket, usePortfolio } from "@/lib/client/api";
import { useHunchWallet } from "@/lib/client/wallet";
import { useNow } from "@/lib/client/use-now";
import { useToast } from "@/lib/client/toast";
import { CLUSTER, explorerAccount, explorerTx, siteUrl } from "@/lib/config";
import { ago, cents, curveOf, questionOf, shares, shortAddr, usd } from "@/lib/market";
import { accrue, costToMove, lEffective, poolValue, reservesFromPrice, type CurveState, type Side } from "@/lib/pm-math";
import type { MarketDetail } from "@/lib/server/chain";
import { BlinkPreview } from "./blink-preview";
import { Delta } from "./market-card";
import { PhiCurve } from "./phi-curve";
import { PriceChart } from "./price-chart";
import { TradePanel } from "./trade-panel";
import { Avatar } from "./wallet";
import { Button, Countdown, OddsBar, Spinner, StatusPill, Tween, cx } from "./ui";

export function MarketScreen({ initial }: { initial: MarketDetail }) {
  const { data } = useMarket(initial.id, initial);
  const m = data ?? initial;
  const params = useSearchParams();
  const sideParam = params.get("side");
  const [preview, setPreview] = useState<{ p: number | null; side: Side }>({ p: null, side: "yes" });
  const onPreview = useCallback((p: number | null, side: Side) => setPreview((cur) => (cur.p === p && cur.side === side ? cur : { p, side })), []);
  const q = questionOf(m);
  const [tab, setTab] = useState<"rules" | "activity" | "curve">("rules");

  return (
    <div className="pt-6">
      {params.get("fresh") ? <FreshBanner m={m} /> : null}
      <nav className="kicker flex items-center gap-2">
        <Link href="/" className="hover:text-ink">
          Front page
        </Link>
        <span>/</span>
        <span>{m.meta?.category ?? "pm-AMM market"}</span>
        {!m.native ? <span className="rounded-full border border-ink/20 px-2 py-0.5 normal-case tracking-normal">Created outside Hunch</span> : null}
      </nav>

      <div className="mt-4 grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <StatusPill status={m.status} winningSide={m.winningSide} />
            {m.status === "open" ? (
              <span className="text-[13px] text-ink-2">
                Closes in <Countdown endTs={m.endTs} className="font-semibold text-ink" />
              </span>
            ) : null}
          </div>
          <h1 className="mt-3 text-balance font-serif text-[40px] leading-[1.02] tracking-[-0.02em] sm:text-[58px]">{q}</h1>

          <div className="mt-6 flex flex-wrap items-end justify-between gap-6 border-t border-ink pt-5">
            <div>
              {m.status === "resolved" ? (
                <p className={cx("font-serif text-[88px] leading-[0.85]", m.winningSide === 1 ? "text-yes" : "text-no")}>{m.winningSide === 1 ? "YES" : "NO"}</p>
              ) : (
                <p className="font-serif text-[88px] leading-[0.85] tracking-[-0.04em]">
                  <Tween value={m.price * 100} format={(v) => `${v.toFixed(v >= 10 && v <= 90 ? 0 : 1)}%`} className={m.price >= 0.5 ? "text-yes" : "text-no"} />
                </p>
              )}
              <div className="mt-2 flex items-center gap-3">
                <span className="font-serif text-[19px] italic text-ink-2">{m.status === "resolved" ? "final result" : "chance of yes"}</span>
                {m.status !== "resolved" ? <Delta now={m.price} before={m.price24h} /> : null}
              </div>
            </div>
            <dl className="grid grid-cols-3 gap-x-8 gap-y-1 text-right">
              <Stat k="Volume" v={usd(m.volume, { compact: true })} />
              <Stat k="Traders" v={String(m.traders)} />
              <Stat k="Pool" v={usd(m.vaultBalance, { compact: true })} />
            </dl>
          </div>
          <OddsBar price={m.price} className="mt-5" height={8} />
          <div className="num mt-1.5 flex justify-between text-[12px] font-semibold">
            <span className="text-yes">YES {cents(m.price)}</span>
            <span className="text-no">NO {cents(1 - m.price)}</span>
          </div>

          <div className="mt-8">
            <PriceChart points={m.history} startTs={m.startTs} endTs={m.endTs} />
          </div>

          <div className="mt-10">
            <div className="flex gap-6 border-b border-rule text-[14px] font-semibold" role="tablist">
              {(
                [
                  ["rules", "Rules"],
                  ["activity", `Activity${m.tape.length ? ` · ${m.tape.filter((t) => t.kind === "buy" || t.kind === "sell").length}` : ""}`],
                  ["curve", "Under the hood"],
                ] as const
              ).map(([k, label]) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cx("-mb-px border-b-2 pb-2.5 transition-colors", tab === k ? "border-ink text-ink" : "border-transparent text-ink-3 hover:text-ink")}>
                  {label}
                </button>
              ))}
            </div>
            <div className="pt-6">
              {tab === "rules" ? <Rules m={m} /> : tab === "activity" ? <Activity m={m} /> : <UnderTheHood m={m} preview={preview} />}
            </div>
          </div>
        </div>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-4 lg:self-start">
          <ResolvedOrTrade m={m} initialSide={sideParam === "yes" || sideParam === "no" ? sideParam : undefined} onPreview={onPreview} />
          <Position m={m} />
          <Creator m={m} />
          <Share m={m} />
        </aside>
      </div>
    </div>
  );
}

/** Shown once, right after creation: the next step is sharing. */
function FreshBanner({ m }: { m: MarketDetail }) {
  const toast = useToast();
  const link = `${siteUrl()}/m/${m.id}`;
  const tweet = `https://x.com/intent/post?text=${encodeURIComponent(`${questionOf(m)}

I'm calling it. Trade it right here 👇`)}&url=${encodeURIComponent(link)}`;
  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-mark px-5 py-4">
      <div>
        <p className="font-serif text-[24px] leading-none">Hot off the press.</p>
        <p className="mt-1 text-[13px] text-ink-2">Your market is live on Solana. Post the link and it unfurls as a Blink anyone can trade.</p>
      </div>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="paper"
          onClick={() => {
            void navigator.clipboard.writeText(link);
            toast.push({ kind: "info", title: "Link copied", body: "It unfurls as a Blink." });
          }}
        >
          Copy link
        </Button>
        <a href={tweet} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center rounded-full bg-ink px-3.5 text-[13px] font-semibold text-paper hover:bg-ink-2">
          Post on X
        </a>
      </div>
    </motion.div>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="kicker">{k}</dt>
      <dd className="num text-[20px] font-semibold">{v}</dd>
    </div>
  );
}

function ResolvedOrTrade({ m, initialSide, onPreview }: { m: MarketDetail; initialSide?: Side; onPreview: (p: number | null, s: Side) => void }) {
  const wallet = useHunchWallet();
  const { data } = usePortfolio(wallet.publicKey);
  const { run, busy } = useAction();
  if (m.status !== "resolved") return <TradePanel m={m} initialSide={initialSide} onPreview={onPreview} />;
  const won = m.winningSide === 1 ? "YES" : "NO";
  const mine = data?.positions.find((p) => p.market.id === m.id && p.claimable);
  return (
    <div className="rounded-3xl border border-ink bg-card p-6 text-center shadow-[5px_5px_0_0_var(--color-ink)]">
      <p className="kicker">Final</p>
      <p className={cx("font-serif text-[64px] leading-none", won === "YES" ? "text-yes" : "text-no")}>{won}</p>
      <p className="mt-2 text-[14px] text-ink-2">Every {won} share now redeems for $1.00.</p>
      {mine ? (
        <Button size="lg" variant={won === "YES" ? "yes" : "no"} className="mt-5 w-full" disabled={busy} onClick={() => run({ url: `/api/actions/m/${m.id}/claim`, marketId: m.id, pending: "Claiming winnings", success: "Winnings claimed. Called it." })}>
          {busy ? <Spinner /> : null} Claim {usd(mine.shares)}
        </Button>
      ) : (
        <p className="mt-5 rounded-xl bg-paper-2 p-3 text-[13px] text-ink-2">{wallet.publicKey ? "No winning shares in this wallet." : "Connect to check for winnings."}</p>
      )}
    </div>
  );
}

function Position({ m }: { m: MarketDetail }) {
  const wallet = useHunchWallet();
  const { data } = usePortfolio(wallet.publicKey);
  const me = wallet.publicKey?.toBase58();
  const pos = data?.positions.filter((p) => p.market.id === m.id) ?? [];
  if (!me || pos.length === 0) return null;
  // Cost basis from this wallet's on-chain trades in this market.
  const mine = m.tape.filter((t) => t.trader === me);
  const cost = mine.reduce((s, t) => s + (t.kind === "buy" ? t.usdc : t.kind === "sell" ? -t.usdc : 0), 0);
  const value = pos.reduce((s, p) => s + p.value, 0);
  const pnl = value - cost;
  return (
    <div className="rounded-2xl border border-ink/15 bg-card p-5">
      <p className="kicker">Your position</p>
      <div className="mt-3 space-y-2">
        {pos.map((p) => (
          <div key={p.side} className="flex items-baseline justify-between">
            <span className={cx("text-[15px] font-semibold", p.side === "yes" ? "text-yes" : "text-no")}>
              {shares(p.shares)} {p.side.toUpperCase()}
            </span>
            <span className="num text-[13px] text-ink-2">pays {usd(p.shares)} if {p.side.toUpperCase()}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-baseline justify-between border-t border-rule pt-3 text-[14px]">
        <span className="text-ink-2">Worth now</span>
        <span className="num font-semibold">
          {usd(value)}
          {cost > 0 ? <span className={cx("ml-2 text-[12px]", pnl >= 0 ? "text-yes" : "text-no")}>{pnl >= 0 ? "+" : "−"}{usd(Math.abs(pnl))}</span> : null}
        </span>
      </div>
    </div>
  );
}

function Creator({ m }: { m: MarketDetail }) {
  const wallet = useHunchWallet();
  const { run, busy } = useAction();
  const [confirm, setConfirm] = useState<Side | null>(null);
  if (wallet.publicKey?.toBase58() !== m.authority || m.status === "resolved") return null;
  return (
    <div className="rounded-2xl border-2 border-dashed border-ink/40 p-5">
      <p className="kicker">You created this market</p>
      {m.status === "open" ? (
        <p className="mt-2 text-[14px] text-ink-2">
          You earn 1% of every trade. When trading closes (<Countdown endTs={m.endTs} />) you&apos;ll resolve it here, by its rules.
        </p>
      ) : (
        <>
          <p className="mt-2 text-[14px] text-ink-2">Trading has closed. Resolve it by the rules you published; traders are counting on you.</p>
          {confirm ? (
            <div className="mt-4 rounded-xl bg-paper-2 p-3">
              <p className="text-[14px]">
                Resolve <b className={confirm === "yes" ? "text-yes" : "text-no"}>{confirm.toUpperCase()}</b>? This is final and can&apos;t be undone.
              </p>
              <div className="mt-3 flex gap-2">
                <Button
                  size="sm"
                  variant={confirm === "yes" ? "yes" : "no"}
                  disabled={busy}
                  onClick={async () => {
                    await run({ url: `/api/markets/${m.id}/resolve?side=${confirm}`, marketId: m.id, pending: `Resolving ${confirm.toUpperCase()}`, success: "Market resolved" });
                    setConfirm(null);
                  }}
                >
                  {busy ? <Spinner /> : null} Confirm
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="yes" onClick={() => setConfirm("yes")}>
                Resolve YES
              </Button>
              <Button variant="no" onClick={() => setConfirm("no")}>
                Resolve NO
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Share({ m }: { m: MarketDetail }) {
  const toast = useToast();
  const link = `${siteUrl()}/m/${m.id}`;
  const actionUrl = `${siteUrl()}/api/actions/m/${m.id}`;
  const dial = `https://dial.to/?action=${encodeURIComponent(`solana-action:${actionUrl}`)}${CLUSTER === "devnet" ? "&cluster=devnet" : ""}`;
  const tweet = `https://x.com/intent/post?text=${encodeURIComponent(`${questionOf(m)}\n\nI'm calling it. Trade it right here 👇`)}&url=${encodeURIComponent(link)}`;
  return (
    <div className="rounded-2xl border border-ink/15 bg-card p-5">
      <div className="flex items-baseline justify-between">
        <p className="kicker">Share as a Blink</p>
        <span className="text-[11px] text-ink-3">live preview</span>
      </div>
      <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">Paste the link anywhere Blinks unfurl and people trade without leaving their feed. This card is the real thing: its buttons work.</p>
      <div className="mt-4">
        <BlinkPreview url={`/api/actions/m/${m.id}`} marketId={m.id} />
      </div>
      <div className="mt-4 flex gap-2">
        <Button
          size="sm"
          variant="paper"
          className="flex-1"
          onClick={() => {
            void navigator.clipboard.writeText(link);
            toast.push({ kind: "info", title: "Link copied", body: "It unfurls as a Blink." });
          }}
        >
          Copy link
        </Button>
        <a href={tweet} target="_blank" rel="noreferrer" className="inline-flex h-8 flex-1 items-center justify-center rounded-full bg-ink text-[13px] font-semibold text-paper hover:bg-ink-2">
          Post on X
        </a>
      </div>
      <div className="mt-3 flex justify-between text-[12px] text-ink-3">
        <a href={dial} target="_blank" rel="noreferrer" className="hover:text-ink">
          Open on dial.to ↗
        </a>
        <a href={`/api/actions/m/${m.id}`} target="_blank" rel="noreferrer" className="hover:text-ink">
          Action JSON ↗
        </a>
      </div>
    </div>
  );
}

function Rules({ m }: { m: MarketDetail }) {
  return (
    <div className="grid gap-6 sm:grid-cols-[1fr_220px]">
      <div>
        <p className="kicker">Resolves YES if</p>
        <p className="mt-2 font-serif text-[22px] leading-snug">{m.meta?.rules ?? "This market was created outside Hunch and carries no published rules. Its creator decides the outcome."}</p>
        {m.meta?.source ? (
          <p className="mt-4 text-[14px]">
            <span className="text-ink-3">Source: </span>
            <a href={m.meta.source} target="_blank" rel="noreferrer nofollow" className="link-underline font-medium">
              {m.meta.source.replace(/^https?:\/\//, "")} ↗
            </a>
          </p>
        ) : null}
        <p className="mt-6 rounded-xl bg-paper-2 p-4 text-[13px] leading-relaxed text-ink-2">
          Resolution is by the market&apos;s creator after trading closes, as with every pm-AMM market today. The rules above are stored on-chain in the creation transaction, so they can&apos;t be edited after people trade.
        </p>
      </div>
      <dl className="space-y-3 text-[13px]">
        <Meta k="Creator" v={<Addr a={m.authority} />} />
        <Meta k="Opened" v={new Date(m.startTs * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} />
        <Meta k="Closes" v={new Date(m.endTs * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} />
        <Meta k="Market" v={<a href={explorerAccount(m.pda)} target="_blank" rel="noreferrer" className="num hover:underline">{shortAddr(m.pda)} ↗</a>} />
        <Meta k="Market id" v={<span className="num">{m.id}</span>} />
      </dl>
    </div>
  );
}

function Meta({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div>
      <dt className="kicker">{k}</dt>
      <dd className="mt-0.5">{v}</dd>
    </div>
  );
}

function Addr({ a }: { a: string }) {
  return (
    <a href={explorerAccount(a)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:underline">
      <Avatar seed={a} size={16} />
      <span className="num">{shortAddr(a)}</span>
    </a>
  );
}

function Activity({ m }: { m: MarketDetail }) {
  const now = useNow(15_000);
  const rows = m.tape;
  if (rows.length === 0) return <p className="text-[14px] text-ink-3">No activity indexed yet. Trades appear here as they land.</p>;
  return (
    <ul className="divide-y divide-rule">
      {rows.map((t) => (
        <li key={t.sig} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 py-2.5 text-[14px]">
          <Avatar seed={t.trader} size={22} />
          <span className="min-w-0 truncate">
            <span className="num text-ink-2">{shortAddr(t.trader)}</span>{" "}
            {t.kind === "buy" || t.kind === "sell" ? (
              <>
                {t.kind === "buy" ? "bought" : "sold"}{" "}
                <b className={t.side === "yes" ? "text-yes" : "text-no"}>
                  {shares(t.shares)} {t.side?.toUpperCase()}
                </b>{" "}
                for <span className="num font-semibold">{usd(t.usdc)}</span>
                {t.shares > 0 ? <span className="num text-ink-3"> · {cents(t.usdc / t.shares)}</span> : null}
              </>
            ) : t.kind === "create" ? (
              <>
                opened the market with <span className="num font-semibold">{usd(t.usdc)}</span> of liquidity
              </>
            ) : t.kind === "lp" ? (
              <>
                added <span className="num font-semibold">{usd(t.usdc)}</span> of liquidity
              </>
            ) : t.kind === "resolve" ? (
              <>
                resolved it <b className={t.side === "yes" ? "text-yes" : "text-no"}>{t.side?.toUpperCase()}</b>
              </>
            ) : (
              <>
                claimed <span className="num font-semibold">{usd(t.usdc)}</span>
              </>
            )}
          </span>
          <a href={explorerTx(t.sig)} target="_blank" rel="noreferrer" className="num text-[12px] text-ink-3 hover:text-ink">
            {now ? ago(t.ts, now) : ""} ↗
          </a>
        </li>
      ))}
    </ul>
  );
}

function UnderTheHood({ m, preview }: { m: MarketDetail; preview: { p: number | null; side: Side } }) {
  const now = useNow(10_000, m.lastAccrualTs);
  const s = curveOf(m);
  const stats = useMemo(() => {
    if (!now) return null;
    const { lEff, price } = accrue(s, now);
    const open = m.status === "open" && lEff > 0;
    return {
      lEff,
      value: open ? poolValue(price, lEff) : 0,
      move10: open ? costToMove(s, Math.min(0.99, price + 0.1), now) : 0,
      move10Tomorrow: open && m.endTs - now > 86400 ? costToMove(sameOddsLater(s, price, now, 86400), Math.min(0.99, price + 0.1), now) : null,
      lOpen: lEffective(m.lZero, m.endTs - m.startTs),
    };
  }, [now, s, m]);
  return (
    <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
      <div>
        <PhiCurve state={s} startTs={m.startTs} previewPrice={preview.p} side={preview.side} />
      </div>
      <div className="space-y-5 text-[14px] leading-relaxed text-ink-2">
        <p>
          This market is priced by the <b className="text-ink">pm-AMM</b>, Paradigm&apos;s AMM designed for outcome tokens. The YES price is <span className="num text-ink">P = Φ((y − x) / L)</span>, a normal CDF of the pool&apos;s net demand.
        </p>
        <p>
          Its liquidity <span className="num text-ink">L = L₀·√(T − t)</span> shrinks as the deadline nears, so the curve steepens: late information moves the odds faster, and LPs bleed value at a constant rate instead of all at once at expiry.
        </p>
        {stats ? (
          <dl className="grid grid-cols-2 gap-3">
            <Box k="Liquidity L now" v={(stats.lEff / 1e6).toLocaleString("en-US", { maximumFractionDigits: 0 })} />
            <Box k="Pool value" v={usd(stats.value)} />
            <Box k="Cost to move +10 pts" v={stats.move10 ? usd(stats.move10) : "n/a"} />
            <Box k="…same, in 24h" v={stats.move10Tomorrow ? usd(stats.move10Tomorrow) : "n/a"} />
          </dl>
        ) : null}
      </div>
    </div>
  );
}

function Box({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-xl bg-paper-2 px-3 py-2.5">
      <dt className="kicker">{k}</dt>
      <dd className="num mt-0.5 text-[18px] font-semibold text-ink">{v}</dd>
    </div>
  );
}

/** The same pool `dt` seconds later at unchanged odds (what accrual will do). */
function sameOddsLater(s: CurveState, price: number, now: number, dt: number): CurveState {
  const rem = s.endTs - now;
  const lZero = s.lZero * Math.sqrt((rem - dt) / rem);
  const { x, y } = reservesFromPrice(price, lEffective(lZero, rem));
  return { ...s, lZero, reserveYes: x, reserveNo: y, lastAccrualTs: now };
}
