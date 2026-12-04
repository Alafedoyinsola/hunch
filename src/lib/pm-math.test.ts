import { describe, expect, it } from "vitest";
import {
  Phi,
  PhiInv,
  accrue,
  costToMove,
  lEffective,
  lZeroForDeposit,
  phi,
  quoteBuy,
  quoteSell,
  reservesFromPrice,
  spotPrice,
  type CurveState,
} from "./pm-math";

const DAY = 86_400;

/** A market seeded like the program does: first deposit sets max(x, y) = deposit. */
function seeded(price: number, depositUsdc: number, duration = 7 * DAY, now = 1_000_000): CurveState {
  const lZero = lZeroForDeposit(depositUsdc * 1e6, price, duration);
  const { x, y } = reservesFromPrice(price, lEffective(lZero, duration));
  return { reserveYes: x, reserveNo: y, lZero, endTs: now + duration, lastAccrualTs: now, hasLiquidity: true, resolved: false };
}

describe("normal distribution", () => {
  it("matches reference values of Φ", () => {
    expect(Phi(0)).toBe(0.5);
    expect(Phi(1)).toBeCloseTo(0.8413447460685429, 13);
    expect(Phi(-1.96)).toBeCloseTo(0.024997895148220435, 14);
    expect(Phi(3)).toBeCloseTo(0.9986501019683699, 13);
    expect(Phi(-5)).toBeCloseTo(2.866515718791939e-7, 18);
  });

  it("inverts Φ", () => {
    for (const p of [0.0001, 0.01, 0.2, 0.5, 0.73, 0.99, 0.9999]) {
      expect(Phi(PhiInv(p))).toBeCloseTo(p, 12);
    }
  });

  it("has the right pdf", () => {
    expect(phi(0)).toBeCloseTo(0.3989422804014327, 15);
  });
});

describe("curve", () => {
  it("prices reserves back to the seed price", () => {
    for (const p of [0.05, 0.3, 0.5, 0.62, 0.95]) {
      expect(spotPrice(seeded(p, 100))).toBeCloseTo(p, 9);
    }
  });

  it("satisfies the invariant (y−x)Φ(z) + Lφ(z) − y = 0", () => {
    const l = 1234.5;
    const { x, y } = reservesFromPrice(0.37, l);
    const z = (y - x) / l;
    expect((y - x) * Phi(z) + l * phi(z) - y).toBeCloseTo(0, 6);
  });

  it("seeds max(x, y) = deposit", () => {
    const s = seeded(0.3, 50);
    expect(Math.max(s.reserveYes, s.reserveNo)).toBeCloseTo(50e6, 0);
  });
});

describe("accrual", () => {
  it("keeps the price and shrinks reserves as time passes", () => {
    const s = seeded(0.64, 100);
    const later = accrue(s, s.lastAccrualTs + 3 * DAY);
    expect(later.price).toBeCloseTo(0.64, 9);
    expect(later.x).toBeLessThan(s.reserveYes);
    expect(later.y).toBeLessThan(s.reserveNo);
    expect(Phi((later.y - later.x) / later.lEff)).toBeCloseTo(0.64, 9);
  });
});

describe("quotes", () => {
  const now = 1_000_000;

  it("buying YES raises the YES price and pays out ≥ cost when it wins", () => {
    const s = seeded(0.5, 1000);
    const q = quoteBuy(s, "yes", 10e6, now);
    expect(q.fee).toBe(200_000);
    expect(q.priceAfter).toBeGreaterThan(0.5);
    expect(q.sharesOut).toBeGreaterThan(10e6); // bought below 1.0
    expect(q.avgPrice).toBeGreaterThan(0.5);
    expect(q.avgPrice).toBeLessThan(q.priceAfter / 0.98 + 1e-9);
  });

  it("buying NO lowers the YES price", () => {
    const q = quoteBuy(seeded(0.5, 1000), "no", 25e6, now);
    expect(q.priceAfter).toBeLessThan(0.5);
  });

  it("is symmetric at 50/50", () => {
    const s = seeded(0.5, 1000);
    const yes = quoteBuy(s, "yes", 40e6, now);
    const no = quoteBuy(s, "no", 40e6, now);
    expect(Math.abs(yes.sharesOut - no.sharesOut)).toBeLessThanOrEqual(1);
    expect(yes.priceAfter + no.priceAfter).toBeCloseTo(1, 9);
  });

  it("a buy then an immediate sell costs about the two 2% fees", () => {
    const s = seeded(0.5, 1000);
    const buy = quoteBuy(s, "yes", 20e6, now);
    const { x, y, lEff } = accrue(s, now);
    // apply the buy to the state
    const yn = y + (buy.amountIn - buy.fee);
    const xn = x - (buy.sharesOut - (buy.amountIn - buy.fee));
    const after: CurveState = { ...s, reserveYes: xn, reserveNo: yn, lastAccrualTs: now };
    expect(spotPrice(after)).toBeCloseTo(Phi((yn - xn) / lEff), 9);
    const sell = quoteSell(after, "yes", buy.sharesOut, now);
    const loss = 1 - sell.amountOut / buy.amountIn;
    expect(loss).toBeGreaterThan(0.035);
    expect(loss).toBeLessThan(0.045);
    expect(sell.priceAfter).toBeCloseTo(0.5, 4);
  });

  it("a deeper pool moves less", () => {
    const shallow = quoteBuy(seeded(0.5, 100), "yes", 10e6, now);
    const deep = quoteBuy(seeded(0.5, 10_000), "yes", 10e6, now);
    expect(deep.priceAfter - 0.5).toBeLessThan(shallow.priceAfter - 0.5);
  });

  it("costToMove agrees with quoteBuy", () => {
    const s = seeded(0.5, 500);
    const cost = costToMove(s, 0.6, now);
    const q = quoteBuy(s, "yes", cost, now);
    expect(q.priceAfter).toBeCloseTo(0.6, 3);
  });

  it("rejects trades on closed or resolved markets", () => {
    const s = seeded(0.5, 100);
    expect(() => quoteBuy(s, "yes", 1e6, s.endTs)).toThrow(/closed/);
    expect(() => quoteBuy({ ...s, resolved: true }, "yes", 1e6, now)).toThrow(/resolved/);
    expect(() => quoteBuy({ ...s, hasLiquidity: false }, "yes", 1e6, now)).toThrow(/liquidity/);
  });
});
