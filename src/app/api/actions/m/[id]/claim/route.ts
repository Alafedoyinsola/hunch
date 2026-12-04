import { actionError, actionJson, actionOptions, readAccount, type ActionPostResponse } from "@/lib/actions";
import { usd } from "@/lib/market";
import { connection, getMarketView } from "@/lib/server/chain";
import { TxError, buildClaimTx, encodeTx } from "@/lib/tx";

type Ctx = { params: Promise<{ id: string }> };

export const OPTIONS = actionOptions;

/** Claim winnings on a resolved market: $1 per winning share. */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  let account;
  try {
    account = await readAccount(req);
  } catch (e) {
    return actionError((e as Error).message);
  }
  const m = await getMarketView(id).catch(() => null);
  if (!m) return actionError("Market not found", 404);
  try {
    const { tx, payout } = await buildClaimTx(connection(), m, account);
    const body: ActionPostResponse = {
      type: "transaction",
      transaction: encodeTx(tx),
      message: `Claiming ${usd(payout)}.`,
      links: { next: { type: "post", href: `/api/actions/m/${id}/done?kind=claim&usdc=${payout}` } },
    };
    return actionJson(body);
  } catch (e) {
    if (e instanceof TxError) return actionError(e.message, e.status);
    console.error("[actions] claim failed", e);
    return actionError("Couldn't build the claim. Try again in a moment.", 500);
  }
}
