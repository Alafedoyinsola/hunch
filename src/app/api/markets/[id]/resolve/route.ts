import { actionError, actionJson, readAccount } from "@/lib/actions";
import { connection, getMarketView } from "@/lib/server/chain";
import { TxError, buildResolveTx, encodeTx } from "@/lib/tx";

/** Creator-only: resolve a closed market. ?side=yes|no, body { account }. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const side = new URL(req.url).searchParams.get("side");
  if (side !== "yes" && side !== "no") return actionError("Pick YES or NO.");
  let account;
  try {
    account = await readAccount(req);
  } catch (e) {
    return actionError((e as Error).message);
  }
  const m = await getMarketView(id).catch(() => null);
  if (!m) return actionError("Market not found", 404);
  try {
    const tx = await buildResolveTx(connection(), m, account, side);
    return actionJson({ type: "transaction", transaction: encodeTx(tx), message: `Resolving ${side.toUpperCase()}.` });
  } catch (e) {
    if (e instanceof TxError) return actionError(e.message, e.status);
    console.error("[api] resolve", e);
    return actionError("Couldn't build the transaction.", 500);
  }
}
