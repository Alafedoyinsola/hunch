import type { HunchMeta } from "./meta";
import { spotPrice, type CurveState } from "./pm-math";

/** Serializable market snapshot shared by server, client, Blinks and OG images. */
export interface MarketView {
  /** Numeric market id (u48) as a string: the URL slug. */
  id: string;
  pda: string;
  authority: string;
  yesMint: string;
  noMint: string;
  /** On-chain name (≤ 64 bytes). */
  name: string;
  meta: HunchMeta | null;
  startTs: number;
  endTs: number;
  lastAccrualTs: number;
  /** Raw micro-units. */
  reserveYes: number;
  reserveNo: number;
  lZero: number;
  totalLpShares: number;
  resolved: boolean;
  /** 0 unresolved · 1 YES · 2 NO */
  winningSide: 0 | 1 | 2;
  initialPriceBps: number;
  /** Collateral held by the market vault, raw. */
  vaultBalance: number;
  /** YES price now, 0..1. */
  price: number;
  status: MarketStatus;
}

export type MarketStatus = "open" | "awaiting" | "resolved";

export interface MarketSummary extends MarketView {
  volume: number;
  trades: number;
  traders: number;
  /** Crowd markets: wallets counted toward the target so far (team excluded, $1+ bought). */
  crowd?: number;
  /** YES price 24h ago (or at open), for the change badge. */
  price24h: number;
  spark: number[];
}

export function curveOf(m: Pick<MarketView, "reserveYes" | "reserveNo" | "lZero" | "endTs" | "lastAccrualTs" | "totalLpShares" | "resolved">): CurveState {
  return {
    reserveYes: m.reserveYes,
    reserveNo: m.reserveNo,
    lZero: m.lZero,
    endTs: m.endTs,
    lastAccrualTs: m.lastAccrualTs,
    hasLiquidity: m.totalLpShares > 0,
    resolved: m.resolved,
  };
}

export function statusOf(m: { resolved: boolean; endTs: number }, now = Date.now() / 1000): MarketStatus {
  if (m.resolved) return "resolved";
  return now >= m.endTs ? "awaiting" : "open";
}

export function questionOf(m: Pick<MarketView, "meta" | "name">): string {
  return m.meta?.question ?? m.name;
}

export function priceOf(m: Parameters<typeof curveOf>[0] & { winningSide?: number }): number {
  if (m.resolved && m.winningSide === 1) return 1;
  if (m.resolved && m.winningSide === 2) return 0;
  return spotPrice(curveOf(m));
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

export function pct(p: number, digits = 0): string {
  const v = p * 100;
  if (digits === 0 && v > 0 && v < 1) return "<1%";
  if (digits === 0 && v < 100 && v > 99) return ">99%";
  return `${v.toFixed(digits)}%`;
}

/** Price as cents, e.g. 0.623 → "62¢". */
export function cents(p: number): string {
  const c = p * 100;
  if (c < 1) return `${c.toFixed(1)}¢`;
  return `${Math.round(c)}¢`;
}

export function usd(raw: number, opts: { compact?: boolean; decimals?: number } = {}): string {
  const v = raw / 1e6;
  if (opts.compact && Math.abs(v) >= 1000) {
    return "$" + new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(v);
  }
  const d = opts.decimals ?? (Math.abs(v) >= 100 ? 0 : 2);
  return "$" + v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function shares(raw: number): string {
  const v = raw / 1e6;
  return v.toLocaleString("en-US", { maximumFractionDigits: v >= 100 ? 0 : 2 });
}

export function timeLeft(endTs: number, now = Date.now() / 1000): string {
  const s = Math.max(0, Math.floor(endTs - now));
  if (s <= 0) return "closed";
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d >= 2) return `${d}d left`;
  if (d === 1) return `1d ${h}h left`;
  if (h >= 1) return `${h}h ${m}m left`;
  if (m >= 1) return `${m}m left`;
  return `${s}s left`;
}

export function shortAddr(a: string): string {
  return a.length > 10 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a;
}

export function ago(ts: number, now = Date.now() / 1000): string {
  const s = Math.max(0, Math.floor(now - ts));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
