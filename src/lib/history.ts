/**
 * Price history without an indexer: replay the market's on-chain events
 * through the pm-AMM curve. Swaps move the price; deposits deepen the pool
 * (price unchanged); time decays L_eff. The last point is pinned to the true
 * on-chain spot price, so any drift (e.g. from LP withdrawals we can't size)
 * never shows up in the headline number.
 */
import { lZeroForDeposit, quoteBuy, quoteSell, reservesFromPrice, lEffective, type CurveState } from "./pm-math";

export type TradeKind = "create" | "buy" | "sell" | "lp" | "claim" | "resolve";

export interface Trade {
  sig: string;
  ts: number;
  kind: TradeKind;
  side?: "yes" | "no";
  trader: string;
  /** Collateral moved, raw (gross, fee included). */
  usdc: number;
  /** Outcome shares moved, raw. */
  shares: number;
}

export interface PricePoint {
  t: number;
  p: number;
}

export function replayPrices(
  trades: Trade[],
  market: { startTs: number; endTs: number; initialPriceBps: number },
  current: { price: number; now: number },
): PricePoint[] {
  const events = [...trades].sort((a, b) => a.ts - b.ts);
  let price = (market.initialPriceBps || 5000) / 10_000;
  let lZero = 0;
  const points: PricePoint[] = [{ t: market.startTs, p: price }];

  for (const e of events) {
    const tRem = market.endTs - e.ts;
    if (tRem <= 0) break;
    if (e.kind === "create" || e.kind === "lp") {
      if (e.usdc > 0) lZero += lZeroForDeposit(e.usdc, price, tRem);
      continue;
    }
    if ((e.kind !== "buy" && e.kind !== "sell") || !e.side || lZero <= 0) continue;
    const { x, y } = reservesFromPrice(price, lEffective(lZero, tRem));
    const state: CurveState = {
      reserveYes: x,
      reserveNo: y,
      lZero,
      endTs: market.endTs,
      lastAccrualTs: e.ts,
      hasLiquidity: true,
      resolved: false,
    };
    try {
      price = e.kind === "buy" ? quoteBuy(state, e.side, e.usdc, e.ts).priceAfter : quoteSell(state, e.side, e.shares, e.ts).priceAfter;
      points.push({ t: e.ts, p: price });
    } catch {
      /* dust trade — skip */
    }
  }
  points.push({ t: Math.min(current.now, market.endTs), p: current.price });
  return points;
}

/** Resample to `n` evenly spaced points (step function), for sparklines. */
export function resample(points: PricePoint[], n: number, from: number, to: number): number[] {
  if (points.length === 0) return [];
  const out: number[] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = from + ((to - from) * i) / (n - 1);
    while (j + 1 < points.length && points[j + 1].t <= t) j++;
    out.push(points[j].p);
  }
  return out;
}

export function priceAt(points: PricePoint[], t: number): number {
  let p = points[0]?.p ?? 0.5;
  for (const pt of points) {
    if (pt.t > t) break;
    p = pt.p;
  }
  return p;
}
