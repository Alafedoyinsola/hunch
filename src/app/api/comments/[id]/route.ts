import { PublicKey } from "@solana/web3.js";
import { connection as requestTime } from "next/server";
import { invalidate } from "@/lib/server/cache";
import { connection, getMarketView, heldSide, marketComments } from "@/lib/server/chain";
import { TxError, buildCommentTx, encodeTx } from "@/lib/tx";

type Ctx = { params: Promise<{ id: string }> };

/** A market's comment thread, rebuilt from on-chain memos. */
export async function GET(_req: Request, { params }: Ctx) {
  await requestTime(); // live data: never prerender
  const { id } = await params;
  try {
    return Response.json({ comments: await marketComments(id) }, { headers: { "Cache-Control": "public, max-age=4, s-maxage=6" } });
  } catch {
    return Response.json({ comments: [] });
  }
}

/**
 * Build a comment transaction: a memo signed by `account`, tagged with this
 * market's thread address and the side they hold. Same flow as a trade.
 */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  let account: PublicKey;
  let text = "";
  try {
    const body = (await req.json()) as { account?: string; text?: unknown };
    account = new PublicKey(body.account ?? "");
    text = typeof body.text === "string" ? body.text : "";
  } catch {
    return Response.json({ message: "Connect a wallet to comment." }, { status: 400 });
  }
  const m = await getMarketView(id).catch(() => null);
  if (!m) return Response.json({ message: "Market not found" }, { status: 404 });
  try {
    const side = await heldSide(m, account);
    const tx = await buildCommentTx(connection(), id, account, text, side);
    invalidate(`comments:${id}`);
    return Response.json({ type: "transaction", transaction: encodeTx(tx), message: side ? `Posted as a ${side.toUpperCase()} holder.` : "Posted." });
  } catch (e) {
    const status = e instanceof TxError ? e.status : 500;
    return Response.json({ message: e instanceof TxError ? e.message : "Couldn't post right now. Try again." }, { status });
  }
}
