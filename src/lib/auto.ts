/**
 * Auto-resolving markets: a price rule the server can check by itself.
 *
 *   "Will SOL be at or above $60 at close?"  →  { asset: "SOL", op: ">=", target: 60 }
 *
 * The rule is stored in the market's on-chain memo next to the question, so
 * anyone can check the outcome. At close, Hunch's resolver (the market's
 * on-chain authority) reads the closing price and resolves by the rule.
 */
export const AUTO_ASSETS = ["SOL", "BTC", "ETH"] as const;
export type AutoAsset = (typeof AUTO_ASSETS)[number];
export type AutoOp = ">=" | "<";

export interface AutoRule {
  asset: AutoAsset;
  op: AutoOp;
  /** USD price. */
  target: number;
}

/** Wire form inside the memo: ["SOL", ">=", 60]. */
export type AutoWire = [string, string, number];

export function encodeAuto(r: AutoRule): AutoWire {
  return [r.asset, r.op, r.target];
}

export function decodeAuto(w: unknown): AutoRule | undefined {
  if (!Array.isArray(w) || w.length !== 3) return undefined;
  const [asset, op, target] = w as unknown[];
  if (!(AUTO_ASSETS as readonly unknown[]).includes(asset)) return undefined;
  if (op !== ">=" && op !== "<") return undefined;
  if (typeof target !== "number" || !(target > 0) || !Number.isFinite(target)) return undefined;
  return { asset: asset as AutoAsset, op, target };
}

export function autoProblem(r: Partial<AutoRule>): string | null {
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
  return `Will ${r.asset} be ${r.op === ">=" ? "at or above" : "below"} ${usdPrice(r.target)} at close (${closeLabel})?`;
}

/** The resolution rules stored on-chain (kept short: auto markets carry an extra signer). */
export function autoRules(r: AutoRule): string {
  return `Auto: YES if ${r.asset}/USD is ${r.op === ">=" ? "at or above" : "below"} ${usdPrice(r.target)} at close (1-min candle close, Binance ${r.asset}USDT; Coinbase backup), else NO.`;
}

/** Plain-English explanation for the market page. */
export function autoExplain(r: AutoRule): string {
  return `This market resolves itself. When trading closes, Hunch's resolver reads ${r.asset}/USD from the 1-minute candle that contains the close time (Binance ${r.asset}USDT, or Coinbase ${r.asset}-USD if Binance is unavailable) and resolves YES if it's ${r.op === ">=" ? "at or above" : "below"} ${usdPrice(r.target)}, otherwise NO. The price it used is written on-chain with the result.`;
}

export function autoSource(r: AutoRule): string {
  return `https://www.binance.com/en/trade/${r.asset}_USDT`;
}

export function autoOutcome(r: AutoRule, price: number): "yes" | "no" {
  return (r.op === ">=" ? price >= r.target : price < r.target) ? "yes" : "no";
}
