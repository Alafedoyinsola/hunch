/**
 * pm-AMM math, float64 port of the on-chain program (anchor/programs/pm_amm).
 *
 * Paradigm pm-AMM (Moallemi & Robinson, 2024), dynamic variant:
 *   L_eff(t) = L0 · √(T − t)
 *   P        = Φ((y − x) / L_eff)              (price of YES)
 *   x*(u)    = L_eff · (u·Φ(u) + φ(u) − u)      (YES reserve at u = Φ⁻¹(P))
 *   y*(u)    = L_eff · (u·Φ(u) + φ(u))          (NO reserve)
 *
 * Reserves are stored in raw collateral micro-units (6 dp). Between trades the
 * program "accrues": it keeps P fixed and re-derives reserves at the smaller
 * L_eff, releasing the difference to LPs. Every quote here accrues first, so
 * it matches what the program will compute at `now`.
 *
 * Pure, dependency-free: safe in the browser, in route handlers and in OG images.
 */

export const SWAP_FEE_BPS = 200;
export const PRICE_MIN = 0.0001;
export const PRICE_MAX = 0.9999;
const Z_CLAMP = 5.9;
const SQRT2 = Math.SQRT2;
const INV_SQRT_2PI = 1 / Math.sqrt(2 * Math.PI);
const INV_SQRT_PI = 1 / Math.sqrt(Math.PI);

// ---------------------------------------------------------------------------
// Normal distribution (≈1e-14 accurate; the SDK's A&S version is ≈1e-7)
// ---------------------------------------------------------------------------

/** Complementary error function for x ≥ 0. */
function erfcPos(x: number): number {
  if (x < 2.5) {
    // Maclaurin series of erf: 2/√π Σ (−1)ⁿ x^(2n+1) / (n!(2n+1))
    let term = x;
    let sum = x;
    const x2 = x * x;
    for (let n = 1; n < 200; n++) {
      term *= -x2 / n;
      const add = term / (2 * n + 1);
      sum += add;
      if (Math.abs(add) < 1e-17 * Math.abs(sum)) break;
    }
    return 1 - 2 * INV_SQRT_PI * sum;
  }
  // Continued fraction (evaluated backwards):
  // erfc(x) = e^(−x²)/√π · 1/(x + (1/2)/(x + 1/(x + (3/2)/(x + 2/(x + …)))))
  let f = x;
  for (let k = 80; k >= 1; k--) f = x + k / 2 / f;
  return (Math.exp(-x * x) * INV_SQRT_PI) / f;
}

/** Standard normal pdf φ(z). */
export function phi(z: number): number {
  return INV_SQRT_2PI * Math.exp(-0.5 * z * z);
}

/** Standard normal cdf Φ(z). */
export function Phi(z: number): number {
  if (z === 0) return 0.5;
  const x = Math.abs(z) / SQRT2;
  const tail = 0.5 * erfcPos(x);
  return z < 0 ? tail : 1 - tail;
}

/** Inverse normal cdf Φ⁻¹(p): Acklam's rational approximation + one Halley step. */
export function PhiInv(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pLow = 0.02425;
  let x: number;
  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= 1 - pLow) {
    const q = p - 0.5;
    const r = q * q;
    x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  // Halley refinement
  const e = Phi(x) - p;
  const u = e * Math.sqrt(2 * Math.PI) * Math.exp((x * x) / 2);
  return x - u / (1 + (x * u) / 2);
}

// ---------------------------------------------------------------------------
// Curve
// ---------------------------------------------------------------------------

export function lEffective(lZero: number, secondsRemaining: number): number {
  return secondsRemaining > 0 ? lZero * Math.sqrt(secondsRemaining) : 0;
}

/** YES reserve on the curve at u = Φ⁻¹(P). */
export function xOfU(u: number, lEff: number): number {
  return lEff * (u * Phi(u) + phi(u) - u);
}

/** NO reserve on the curve at u = Φ⁻¹(P). */
export function yOfU(u: number, lEff: number): number {
  return lEff * (u * Phi(u) + phi(u));
}

export function reservesFromPrice(price: number, lEff: number): { x: number; y: number } {
  const u = PhiInv(clampPrice(price));
  return { x: xOfU(u, lEff), y: yOfU(u, lEff) };
}

/** Pool value V(P) = L_eff · φ(Φ⁻¹(P)), in collateral units. */
export function poolValue(price: number, lEff: number): number {
  return lEff * phi(PhiInv(clampPrice(price)));
}

export function clampPrice(p: number): number {
  return Math.min(PRICE_MAX, Math.max(PRICE_MIN, p));
}

/** Monotone bisection on u ∈ [−8, 8]; f must be increasing. */
function solveIncreasing(f: (u: number) => number, target: number): number {
  let lo = -8;
  let hi = 8;
  for (let i = 0; i < 90; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// ---------------------------------------------------------------------------
// Market state & accrual
// ---------------------------------------------------------------------------

export interface CurveState {
  /** YES reserve, raw micro-units. */
  reserveYes: number;
  /** NO reserve, raw micro-units. */
  reserveNo: number;
  lZero: number;
  /** Unix seconds. */
  endTs: number;
  lastAccrualTs: number;
  /** Whether any LP shares exist (no shares ⇒ no accrual, no liquidity). */
  hasLiquidity: boolean;
  resolved: boolean;
}

/** Current YES price. Accrual keeps P fixed, so it's read at `lastAccrualTs`. */
export function spotPrice(s: CurveState): number {
  const tRem = s.endTs - s.lastAccrualTs;
  const l = lEffective(s.lZero, tRem);
  if (!(l > 0)) return 0.5;
  return clampPrice(Phi((s.reserveNo - s.reserveYes) / l));
}

/** Reserves the program will see at `now` (after its `accrue_first`). */
export function accrue(s: CurveState, now: number): { x: number; y: number; lEff: number; price: number } {
  const price = spotPrice(s);
  const clamped = Math.min(now, s.endTs);
  const tRem = s.endTs - clamped;
  const lEff = lEffective(s.lZero, tRem);
  if (!s.hasLiquidity || s.lZero === 0 || clamped <= s.lastAccrualTs) {
    return { x: s.reserveYes, y: s.reserveNo, lEff: lEffective(s.lZero, s.endTs - Math.max(now, s.lastAccrualTs)), price };
  }
  if (tRem <= 0) return { x: 0, y: 0, lEff: 0, price };
  const { x, y } = reservesFromPrice(price, lEff);
  return { x, y, lEff, price };
}

// ---------------------------------------------------------------------------
// Quotes
// ---------------------------------------------------------------------------

export type Side = "yes" | "no";

export interface BuyQuote {
  side: Side;
  /** Collateral in (raw), fee included. */
  amountIn: number;
  fee: number;
  /** Outcome tokens out (raw). Each pays 1 collateral unit if the side wins. */
  sharesOut: number;
  /** Average price paid per share, fee included (0..1). */
  avgPrice: number;
  priceBefore: number;
  /** YES price after the trade. */
  priceAfter: number;
}

export interface SellQuote {
  side: Side;
  sharesIn: number;
  fee: number;
  /** Collateral out (raw), after fee. */
  amountOut: number;
  avgPrice: number;
  priceBefore: number;
  priceAfter: number;
}

export class QuoteError extends Error {}

function fee(amount: number): number {
  return Math.floor((amount * SWAP_FEE_BPS) / 10_000);
}

function assertTradable(s: CurveState, now: number): void {
  if (s.resolved) throw new QuoteError("Market is resolved");
  if (!s.hasLiquidity || s.lZero <= 0) throw new QuoteError("Market has no liquidity");
  if (now >= s.endTs) throw new QuoteError("Market is closed");
}

/** Buy `side` with `amountIn` raw collateral. Mirrors `swap` UsdcToYes / UsdcToNo. */
export function quoteBuy(s: CurveState, side: Side, amountIn: number, now: number): BuyQuote {
  assertTradable(s, now);
  const a = Math.floor(amountIn);
  if (a <= 0) throw new QuoteError("Amount must be positive");
  const { x, y, lEff, price } = accrue(s, now);
  const f = fee(a);
  const d = a - f;
  let out: number;
  let xn: number;
  let yn: number;
  if (side === "yes") {
    yn = y + d;
    const u = solveIncreasing((v) => yOfU(v, lEff), yn);
    xn = xOfU(u, lEff);
    out = d + (x - xn);
  } else {
    xn = x + d;
    // x(u) is decreasing in u ⇒ solve −x(u) increasing.
    const u = solveIncreasing((v) => -xOfU(v, lEff), -xn);
    yn = yOfU(u, lEff);
    out = d + (y - yn);
  }
  const sharesOut = Math.max(0, Math.floor(out));
  if (sharesOut <= 0) throw new QuoteError("Amount too small");
  return {
    side,
    amountIn: a,
    fee: f,
    sharesOut,
    avgPrice: a / sharesOut,
    priceBefore: price,
    priceAfter: clampPrice(Phi((yn - xn) / lEff)),
  };
}

/** Sell `sharesIn` raw tokens of `side`. Mirrors `swap` YesToUsdc / NoToUsdc. */
export function quoteSell(s: CurveState, side: Side, sharesIn: number, now: number): SellQuote {
  assertTradable(s, now);
  const d = Math.floor(sharesIn);
  if (d <= 0) throw new QuoteError("Amount must be positive");
  const { x, y, lEff, price } = accrue(s, now);
  const z0 = (y - x) / lEff;
  const z = Math.min(Z_CLAMP, Math.max(-Z_CLAMP, side === "yes" ? z0 - d / lEff : z0 + d / lEff));
  const xn = xOfU(z, lEff);
  const yn = yOfU(z, lEff);
  const gross = Math.max(0, Math.floor(side === "yes" ? y - yn : x - xn));
  const f = fee(gross);
  const amountOut = gross - f;
  if (amountOut <= 0) throw new QuoteError("Amount too small");
  return {
    side,
    sharesIn: d,
    fee: f,
    amountOut,
    avgPrice: amountOut / d,
    priceBefore: price,
    priceAfter: clampPrice(Phi(z)),
  };
}

/** minOutput for a quoted output with a slippage tolerance in bps. */
export function withSlippage(output: number, slippageBps: number): number {
  return Math.max(1, Math.floor((output * (10_000 - slippageBps)) / 10_000));
}

/** Collateral needed to push the YES price from its current value to `target`. */
export function costToMove(s: CurveState, target: number, now: number): number {
  const { x, y, lEff, price } = accrue(s, now);
  if (!(lEff > 0)) return 0;
  const u = PhiInv(clampPrice(target));
  if (target > price) {
    // buying YES adds collateral to the NO reserve
    return Math.max(0, (yOfU(u, lEff) - y) / (1 - SWAP_FEE_BPS / 10_000));
  }
  return Math.max(0, (xOfU(u, lEff) - x) / (1 - SWAP_FEE_BPS / 10_000));
}

/** Liquidity L0 seeded by a first deposit at a given price: max(x, y) = deposit. */
export function lZeroForDeposit(depositRaw: number, price: number, durationSecs: number): number {
  const u = PhiInv(clampPrice(price));
  const unit = Math.max(xOfU(u, 1), yOfU(u, 1));
  return depositRaw / unit / Math.sqrt(durationSecs);
}
