/**
 * Auto-resolving markets: a rule the server can check by itself.
 *
 *   Price:  "Will SOL be at or above $60 at close?"  →  { asset: "SOL", op: ">=", target: 60 }
 *   Crowd:  "Will this market reach 25 traders?"      →  { asset: "TRADERS", op: ">=", target: 25 }
 *
 * The rule is stored in the market's on-chain memo next to the question, so
 * anyone can check the outcome. At close, Hunch's resolver (the market's
 * on-chain authority) reads the closing price, or counts the market's own
 * traders from chain, and resolves by the rule.
 */
export const AUTO_ASSETS = ["SOL", "BTC", "ETH"] as const;
export type AutoAsset = (typeof AUTO_ASSETS)[number];
export type AutoOp = ">=" | "<";

export interface PriceRule {
  asset: AutoAsset;
  op: AutoOp;
  /** USD price. */
  target: number;
}

/** A market that settles on itself: YES if enough different wallets trade it. */
export interface CrowdRule {
  asset: "TRADERS";
  op: ">=";
  /** Unique traders needed for YES. */
  target: number;
}

export type AutoRule = PriceRule | CrowdRule;

/** A wallet counts toward a crowd market once it has bought at least this much (raw USDC, 6 decimals). */
export const CROWD_MIN_BUY = 1_000_000;
export const CROWD_MIN = 2;
export const CROWD_MAX = 1000;

export function isCrowd(r: AutoRule | undefined): r is CrowdRule {
  return r?.asset === "TRADERS";
}

/** Wire form inside the memo: ["SOL", ">=", 60] or ["TRADERS", ">=", 25]. */
export type AutoWire = [string, string, number];

export function encodeAuto(r: AutoRule): AutoWire {
  return [r.asset, r.op, r.target];
}

export function decodeAuto(w: unknown): AutoRule | undefined {
  if (!Array.isArray(w) || w.length !== 3) return undefined;
  const [asset, op, target] = w as unknown[];
  if (asset === "TRADERS") {
    if (op !== ">=" || typeof target !== "number" || !Number.isInteger(target) || target < CROWD_MIN || target > CROWD_MAX) return undefined;
    return { asset, op, target };
  }
  if (!(AUTO_ASSETS as readonly unknown[]).includes(asset)) return undefined;
  if (op !== ">=" && op !== "<") return undefined;
  if (typeof target !== "number" || !(target > 0) || !Number.isFinite(target)) return undefined;
  return { asset: asset as AutoAsset, op, target };
}

/** Normalize untrusted input (JSON body or query) into a rule, or explain what's wrong. */
export function parseAuto(raw: { asset?: unknown; op?: unknown; target?: unknown }): AutoRule | string {
  const target = Number(raw.target);
  if (raw.asset === "TRADERS") {
    const r = { asset: "TRADERS" as const, op: ">=" as const, target };
    return autoProblem(r) ?? r;
  }
  const r = { asset: raw.asset as AutoAsset, op: raw.op as AutoOp, target };
  return autoProblem(r) ?? r;
}

export function autoProblem(r: Partial<PriceRule> | Partial<CrowdRule>): string | null {
  if (r.asset === "TRADERS") {
    if (typeof r.target !== "number" || !Number.isInteger(r.target)) return "Enter a whole number of traders.";
    if (r.target < CROWD_MIN) return `Ask for at least ${CROWD_MIN} traders.`;
    if (r.target > CROWD_MAX) return `Keep it to ${CROWD_MAX} traders or fewer.`;
    return null;
  }
  if (!r.asset || !(AUTO_ASSETS as readonly string[]).includes(r.asset)) return "Pick SOL, BTC or ETH.";
  if (r.op !== ">=" && r.op !== "<") return "Pick above or below.";
  if (typeof r.target !== "number" || !(r.target > 0) || !Number.isFinite(r.target)) return "Enter a target price.";
  if (r.target > 10_000_000) return "That target price is too high.";
  return null;
}

export function usdPrice(n: number): string {
  return "$" + n.toLocaleString("en-US", { maximumFractionDigits: n < 10 ? 4 : 2 });
}

/** The question, written from the rule. */
export function autoQuestion(r: AutoRule, closeLabel: string): string {
  if (isCrowd(r)) return `Will this market reach ${r.target} traders by close (${closeLabel})?`;
  return `Will ${r.asset} be ${r.op === ">=" ? "at or above" : "below"} ${usdPrice(r.target)} at close (${closeLabel})?`;
}

/** The resolution rules stored on-chain (kept short: auto markets carry an extra signer). */
export function autoRules(r: AutoRule): string {
  if (isCrowd(r)) return `Auto: YES if at least ${r.target} different wallets each buy $1+ in this market before close (Hunch team wallets not counted), else NO. Counted from chain.`;
  return `Auto: YES if ${r.asset}/USD is ${r.op === ">=" ? "at or above" : "below"} ${usdPrice(r.target)} at close (1-min candle close, Binance ${r.asset}USDT; Coinbase backup), else NO.`;
}

/** Plain-English explanation for the market page. */
export function autoExplain(r: AutoRule): string {
  if (isCrowd(r))
    return `This market settles on itself. When trading closes, Hunch's resolver counts the different wallets that bought at least $1 of YES or NO here, straight from this market's on-chain trades. ${r.target} or more resolves YES, fewer resolves NO. The Hunch team's own wallets don't count, and one wallet counts once however much it trades. The count is written on-chain with the result.`;
  return `This market resolves itself. When trading closes, Hunch's resolver reads ${r.asset}/USD from the 1-minute candle that contains the close time (Binance ${r.asset}USDT, or Coinbase ${r.asset}-USD if Binance is unavailable) and resolves YES if it's ${r.op === ">=" ? "at or above" : "below"} ${usdPrice(r.target)}, otherwise NO. The price it used is written on-chain with the result.`;
}

/** Short label for cards. */
export function autoTag(r: AutoRule): string {
  return isCrowd(r) ? "Settles on its own traders" : `Resolves itself at close from the ${r.asset} price`;
}

export function autoOutcome(r: AutoRule, value: number): "yes" | "no" {
  return (r.op === ">=" ? value >= r.target : value < r.target) ? "yes" : "no";
}

/**
 * Unique wallets that count toward a crowd market: each bought at least
 * CROWD_MIN_BUY in total before close, and isn't an excluded (team) wallet.
 */
export function countCrowd(
  trades: readonly { kind: string; trader: string; usdc: number; ts: number }[],
  opts: { endTs: number; exclude: ReadonlySet<string> },
): number {
  const bought = new Map<string, number>();
  for (const t of trades) {
    if (t.kind !== "buy" || opts.exclude.has(t.trader)) continue;
    if (t.ts && t.ts > opts.endTs) continue;
    bought.set(t.trader, (bought.get(t.trader) ?? 0) + t.usdc);
  }
  let n = 0;
  for (const v of bought.values()) if (v >= CROWD_MIN_BUY) n++;
  return n;
}
