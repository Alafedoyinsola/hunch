"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useAction } from "@/lib/client/action";
import { usePortfolio } from "@/lib/client/api";
import { useHunchWallet } from "@/lib/client/wallet";
import { useNow } from "@/lib/client/use-now";
import { cents, curveOf, shares, usd, type MarketView } from "@/lib/market";
import { QuoteError, quoteBuy, quoteSell, type Side } from "@/lib/pm-math";
import { PhiCurve } from "./phi-curve";
import { Button, Spinner, cx } from "./ui";

const PRESETS = [5, 25, 100];

export function TradePanel({ m, initialSide, onPreview }: { m: MarketView; initialSide?: Side; onPreview?: (p: number | null, side: Side) => void }) {
  const wallet = useHunchWallet();
  const { data: portfolio } = usePortfolio(wallet.publicKey);
  const { run, busy } = useAction();
  const [mode, setMode] = useState<"buy" | "sell">("buy");
  const [side, setSide] = useState<Side>(initialSide ?? (m.price <= 0.5 ? "yes" : "no"));
  const [amount, setAmount] = useState("25");
  const now = useNow(5_000, m.lastAccrualTs);

  const held = useMemo(() => {
    const pos = portfolio?.positions.filter((p) => p.market.id === m.id) ?? [];
    return { yes: pos.find((p) => p.side === "yes")?.shares ?? 0, no: pos.find((p) => p.side === "no")?.shares ?? 0 };
  }, [portfolio, m.id]);
  const balance = portfolio?.usdc ?? 0;

  const n = Number(amount);
  const quote = useMemo(() => {
    if (!(n > 0) || !now) return null;
    try {
      if (mode === "buy") return { kind: "buy" as const, q: quoteBuy(curveOf(m), side, Math.round(n * 1e6), now) };
      return { kind: "sell" as const, q: quoteSell(curveOf(m), side, Math.min(Math.round(n * 1e6), held[side] || Math.round(n * 1e6)), now) };
    } catch (e) {
      return { kind: "error" as const, message: e instanceof QuoteError ? e.message : "Can't quote this" };
    }
  }, [n, now, mode, side, m, held]);

  useEffect(() => {
    onPreview?.(quote && quote.kind !== "error" ? quote.q.priceAfter : null, side);
  }, [quote, side, onPreview]);

  const open = m.status === "open";
  const sidePrice = side === "yes" ? m.price : 1 - m.price;
  const afterSide = quote && quote.kind !== "error" ? (side === "yes" ? quote.q.priceAfter : 1 - quote.q.priceAfter) : null;
  const impact = afterSide !== null ? Math.round((afterSide - sidePrice) * 1000) / 10 : 0;

  const insufficient = mode === "buy" && wallet.publicKey && portfolio && n * 1e6 > balance;
  const noShares = mode === "sell" && wallet.publicKey && held[side] <= 0;

  async function submit() {
    if (!wallet.publicKey) return wallet.setModalOpen(true);
    const url =
      mode === "buy"
        ? `/api/actions/m/${m.id}?side=${side}&amount=${n}`
        : `/api/actions/m/${m.id}?mode=sell&side=${side}&shares=${Math.abs(n * 1e6 - held[side]) < 1 ? "all" : n}`;
    const ok = await run({
      url,
      marketId: m.id,
      pending: mode === "buy" ? `Buying ${side.toUpperCase()}` : `Selling ${side.toUpperCase()}`,
      success: mode === "buy" ? `You called ${side.toUpperCase()}.` : "Cashed out.",
    });
    if (ok && mode === "sell") setAmount("");
  }

  return (
    <div className="rounded-3xl border border-ink bg-card p-5 shadow-[5px_5px_0_0_var(--color-ink)]">
      <div className="flex items-center justify-between">
        <div className="flex gap-1 rounded-full bg-paper-2 p-1 text-[13px] font-semibold">
          {(["buy", "sell"] as const).map((k) => (
            <button
              key={k}
              onClick={() => {
                setMode(k);
                setAmount(k === "sell" ? (held[side] ? String(held[side] / 1e6) : "") : "25");
              }}
              className={cx("rounded-full px-4 py-1.5 capitalize transition-colors", mode === k ? "bg-ink text-paper" : "text-ink-2 hover:text-ink")}
            >
              {k}
            </button>
          ))}
        </div>
        <span className="num text-[12px] text-ink-3">{wallet.publicKey ? (mode === "buy" ? `${usd(balance, { decimals: 2 })} avail.` : `${shares(held[side])} ${side.toUpperCase()} held`) : "Not connected"}</span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        {(["yes", "no"] as const).map((s) => {
          const p = s === "yes" ? m.price : 1 - m.price;
          const active = side === s;
          return (
            <button
              key={s}
              onClick={() => {
                setSide(s);
                if (mode === "sell") setAmount(held[s] ? String(held[s] / 1e6) : "");
              }}
              aria-pressed={active}
              className={cx(
                "relative flex h-[68px] flex-col items-start justify-center rounded-2xl border-2 px-4 text-left transition-all",
                active ? (s === "yes" ? "border-yes bg-yes text-paper" : "border-no bg-no text-paper") : s === "yes" ? "border-yes/25 bg-yes-soft text-yes-deep hover:border-yes" : "border-no/25 bg-no-soft text-no-deep hover:border-no",
              )}
            >
              <span className="text-[12px] font-semibold uppercase tracking-wider opacity-85">{s}</span>
              <span className="num text-[24px] font-semibold leading-none">{cents(p)}</span>
            </button>
          );
        })}
      </div>

      <label className="mt-4 block">
        <span className="kicker">{mode === "buy" ? "Amount" : "Shares to sell"}</span>
        <div className="mt-1.5 flex items-center rounded-2xl border border-ink/20 bg-paper px-4 focus-within:border-ink">
          {mode === "buy" ? <span className="font-serif text-[32px] text-ink-3">$</span> : null}
          <input
            inputMode="decimal"
            type="number"
            min={0}
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0"
            className="num h-14 w-full bg-transparent px-1 text-[28px] font-semibold outline-none placeholder:text-ink-3/50"
            aria-label={mode === "buy" ? "Amount in USDC" : "Shares to sell"}
          />
          {mode === "sell" ? <span className="text-[13px] font-semibold text-ink-3">{side.toUpperCase()}</span> : null}
        </div>
      </label>
      <div className="mt-2 flex gap-1.5">
        {mode === "buy"
          ? PRESETS.map((p) => (
              <button key={p} onClick={() => setAmount(String(p))} className="num rounded-full border border-ink/15 px-3 py-1 text-[12px] font-semibold hover:border-ink">
                ${p}
              </button>
            ))
          : [0.25, 0.5, 1].map((f) => (
              <button key={f} onClick={() => setAmount(String(f === 1 ? held[side] / 1e6 : Math.floor((held[side] * f) / 1e4) / 100))} disabled={!held[side]} className="num rounded-full border border-ink/15 px-3 py-1 text-[12px] font-semibold hover:border-ink disabled:opacity-40">
                {f === 1 ? "Max" : `${f * 100}%`}
              </button>
            ))}
        {mode === "buy" && balance > 0 ? (
          <button onClick={() => setAmount(String(Math.floor(balance / 1e4) / 100))} className="num rounded-full border border-ink/15 px-3 py-1 text-[12px] font-semibold hover:border-ink">
            Max
          </button>
        ) : null}
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl bg-paper-2/70 px-2 pt-2">
        <PhiCurve state={curveOf(m)} startTs={m.startTs} previewPrice={quote && quote.kind !== "error" ? quote.q.priceAfter : null} side={side} compact />
        <p className="pb-2 text-center text-[11px] text-ink-3">Where your trade lands on the pm-AMM curve</p>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.dl key={quote?.kind ?? "none"} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="mt-4 space-y-2 text-[14px]">
          {quote?.kind === "buy" ? (
            <>
              <Row k="Shares" v={`${shares(quote.q.sharesOut)} ${side.toUpperCase()}`} />
              <Row k="Avg price" v={cents(quote.q.avgPrice)} />
              <Row k="Price impact" v={`${impact > 0 ? "+" : ""}${impact} pts`} muted />
              <Row k="Fee (2%)" v={usd(quote.q.fee)} muted />
              <div className="flex items-baseline justify-between border-t border-rule pt-2">
                <dt className="font-semibold">Pays if {side.toUpperCase()}</dt>
                <dd className="text-right">
                  <span className={cx("num text-[20px] font-semibold", side === "yes" ? "text-yes" : "text-no")}>{usd(quote.q.sharesOut)}</span>
                  <span className="num ml-2 text-[12px] text-ink-3">+{Math.round((quote.q.sharesOut / quote.q.amountIn - 1) * 100)}%</span>
                </dd>
              </div>
            </>
          ) : quote?.kind === "sell" ? (
            <>
              <Row k="Avg price" v={cents(quote.q.avgPrice)} />
              <Row k="Price impact" v={`${impact > 0 ? "+" : ""}${impact} pts`} muted />
              <Row k="Fee (2%)" v={usd(quote.q.fee)} muted />
              <div className="flex items-baseline justify-between border-t border-rule pt-2">
                <dt className="font-semibold">You receive</dt>
                <dd className="num text-[20px] font-semibold">{usd(quote.q.amountOut)}</dd>
              </div>
            </>
          ) : quote?.kind === "error" ? (
            <p className="rounded-xl bg-no-soft px-3 py-2 text-[13px] text-no-deep">{quote.message}</p>
          ) : (
            <p className="text-[13px] text-ink-3">Enter an amount to see your payout.</p>
          )}
        </motion.dl>
      </AnimatePresence>

      <Button
        size="lg"
        variant={side === "yes" ? "yes" : "no"}
        className="mt-4 w-full"
        onClick={submit}
        disabled={busy || !open || !quote || quote.kind === "error" || !!insufficient || !!noShares}
      >
        {busy ? <Spinner /> : null}
        {!open
          ? m.status === "resolved"
            ? "Market resolved"
            : "Trading closed"
          : !wallet.publicKey
            ? "Connect to trade"
            : insufficient
              ? "Not enough test USDC"
              : noShares
                ? `No ${side.toUpperCase()} shares to sell`
                : mode === "buy"
                  ? `Buy ${side.toUpperCase()}${n > 0 ? ` for $${n}` : ""}`
                  : `Sell ${side.toUpperCase()}`}
      </Button>
      <p className="mt-3 text-center text-[11px] leading-relaxed text-ink-3">Each share pays $1.00 if {side.toUpperCase()} wins, $0 otherwise. 3% max slippage.</p>
    </div>
  );
}

function Row({ k, v, muted }: { k: string; v: string; muted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between">
      <dt className={muted ? "text-ink-3" : "text-ink-2"}>{k}</dt>
      <dd className={cx("num font-semibold", muted && "font-medium text-ink-2")}>{v}</dd>
    </div>
  );
}
