/**
 * Proof of Foresight: how good a trader's calls are, not just how big.
 *
 * Every buy in a resolved market is a forecast: paying p for a side says
 * "this is worth at least p". When the side wins it pays $1, so the buy's
 * edge is (outcome − p). Averaged over every resolved buy:
 *
 *   edge         mean(outcome − price paid incl. fees), in points: + means you bought underpriced sides
 *   hit rate     share of buys whose side won
 *   Brier score  mean((price − outcome)²): 0 is perfect, 0.25 is a coin flip
 *   calibration  hit rate vs average price, for longshots / toss-ups / favorites
 *
 * Each buy counts once, whatever its size, so a whale can't buy a good score.
 */
export interface Call {
  /** Price paid per share for the side bought, 0..1. */
  price: number;
  won: boolean;
}

export interface Bucket {
  label: string;
  lo: number;
  hi: number;
  n: number;
  /** Average price paid, 0..1. */
  avgPrice: number;
  /** Share that won, 0..1. */
  hitRate: number;
}

export interface Foresight {
  n: number;
  hits: number;
  /** Mean (outcome − price), in points (-100..100). */
  edge: number;
  brier: number;
  buckets: Bucket[];
  label: string;
  /** Enough resolved buys for the label to mean something. */
  scored: boolean;
}

export const FORESIGHT_MIN = 3;

const BUCKETS: [string, number, number][] = [
  ["Longshots (under 35¢)", 0, 0.35],
  ["Toss-ups (35–65¢)", 0.35, 0.65],
  ["Favorites (over 65¢)", 0.65, 1.0001],
];

export function foresightLabel(edge: number, n: number): string {
  if (n < FORESIGHT_MIN) return `Needs ${FORESIGHT_MIN - n} more resolved ${FORESIGHT_MIN - n === 1 ? "trade" : "trades"}`;
  if (edge >= 10) return "Sharp foresight";
  if (edge >= 3) return "Ahead of the market";
  if (edge > -3) return "In line with the market";
  return "Behind the market";
}

export function foresightOf(calls: readonly Call[]): Foresight {
  const valid = calls.filter((c) => Number.isFinite(c.price) && c.price >= 0);
  // Edge uses what was really paid per share (fees included, so it can top $1);
  // Brier and calibration treat the price as a probability, so it's capped at 1.
  const xs = valid.map((c) => ({ price: Math.min(1, c.price), won: c.won }));
  const n = xs.length;
  const hits = xs.filter((c) => c.won).length;
  const o = (c: Call) => (c.won ? 1 : 0);
  const edge = n ? (valid.reduce((s, c) => s + (o(c) - c.price), 0) / n) * 100 : 0;
  const brier = n ? xs.reduce((s, c) => s + (c.price - o(c)) ** 2, 0) / n : 0;
  const buckets = BUCKETS.map(([label, lo, hi]) => {
    const b = xs.filter((c) => c.price >= lo && c.price < hi);
    return {
      label,
      lo,
      hi: Math.min(1, hi),
      n: b.length,
      avgPrice: b.length ? b.reduce((s, c) => s + c.price, 0) / b.length : 0,
      hitRate: b.length ? b.filter((c) => c.won).length / b.length : 0,
    };
  });
  return { n, hits, edge: Math.round(edge * 10) / 10, brier: Math.round(brier * 1000) / 1000, buckets, label: foresightLabel(edge, n), scored: n >= FORESIGHT_MIN };
}
