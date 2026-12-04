import { actionError, actionJson, actionOptions, readAccount, type ActionPostResponse } from "@/lib/actions";
import { marketBlink } from "@/lib/blink";
import { MICRO } from "@/lib/config";
import { cents, shares, usd } from "@/lib/market";
import { connection, getMarketView } from "@/lib/server/chain";
import { TxError, buildBuyTx, buildSellTx, encodeTx } from "@/lib/tx";

type Ctx = { params: Promise<{ id: string }> };

export const OPTIONS = actionOptions;

/** The market's Blink card. */
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const m = await getMarketView(id).catch(() => null);
  if (!m) return actionError("Market not found", 404);
  return actionJson(marketBlink(m), { cache: "public, max-age=5, s-maxage=5" });
}

/**
 * Build a trade transaction for `account`.
 *   ?side=yes|no&amount=<USDC>          buy (the Blink buttons)
 *   ?mode=sell&side=yes|no&shares=<n>   sell (in-app; shares in whole units, "all" = everything)
 */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const url = new URL(req.url);
  const side = url.searchParams.get("side");
  if (side !== "yes" && side !== "no") return actionError("Pick YES or NO.");
  let account;
  try {
    account = await readAccount(req);
  } catch (e) {
    return actionError((e as Error).message);
  }
  const m = await getMarketView(id).catch(() => null);
  if (!m) return actionError("Market not found", 404);
  if (m.status !== "open") return actionError(m.status === "resolved" ? "This market is resolved." : "Trading has closed.", 409);
  const slippage = clampInt(url.searchParams.get("slippageBps"), 50, 2_000, 300);

  try {
    if (url.searchParams.get("mode") === "sell") {
      const raw = url.searchParams.get("shares");
      const amount = raw === "all" ? Number.MAX_SAFE_INTEGER : Math.floor(Number(raw) * MICRO);
      if (!(amount > 0)) return actionError("Enter how many shares to sell.");
      const { tx, quote } = await buildSellTx(connection(), m, account, side, amount, slippage);
      const body: ActionPostResponse = {
        type: "transaction",
        transaction: encodeTx(tx),
        message: `Selling ${shares(quote.sharesIn)} ${side.toUpperCase()} for about ${usd(quote.amountOut)}.`,
        links: { next: { type: "post", href: `/api/actions/m/${id}/done?kind=sell&side=${side}&usdc=${quote.amountOut}&shares=${quote.sharesIn}` } },
      };
      return actionJson(body);
    }

    const amount = Number(url.searchParams.get("amount"));
    if (!(amount >= 1)) return actionError("The minimum is $1.");
    if (amount > 5_000) return actionError("The maximum is $5,000 per trade.");
    const { tx, quote } = await buildBuyTx(connection(), m, account, side, Math.round(amount * MICRO), slippage);
    const body: ActionPostResponse = {
      type: "transaction",
      transaction: encodeTx(tx),
      message: `${shares(quote.sharesOut)} ${side.toUpperCase()} at ${cents(quote.avgPrice)} avg. Pays ${usd(quote.sharesOut)} if ${side.toUpperCase()}.`,
      links: { next: { type: "post", href: `/api/actions/m/${id}/done?kind=buy&side=${side}&usdc=${quote.amountIn}&shares=${quote.sharesOut}` } },
    };
    return actionJson(body);
  } catch (e) {
    if (e instanceof TxError) return actionError(e.message, e.status);
    console.error("[actions] build failed", e);
    return actionError("Couldn't build the transaction. Try again in a moment.", 500);
  }
}

function clampInt(v: string | null, min: number, max: number, dflt: number): number {
  const n = Number(v);
  return Number.isFinite(n) && v !== null ? Math.min(max, Math.max(min, Math.round(n))) : dflt;
}
