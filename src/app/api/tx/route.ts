import { VersionedTransaction } from "@solana/web3.js";
import { mapAnchorError } from "@pm-amm/sdk";
import { connection } from "@/lib/server/chain";

/**
 * Relay a signed transaction through the server's RPC and wait for
 * confirmation. Used by the burner wallet (and as a fallback), so the browser
 * never needs its own RPC endpoint.
 */
export async function POST(req: Request) {
  let tx: VersionedTransaction;
  try {
    const { transaction } = (await req.json()) as { transaction?: string };
    tx = VersionedTransaction.deserialize(Buffer.from(transaction ?? "", "base64"));
  } catch {
    return Response.json({ error: "Invalid transaction" }, { status: 400 });
  }
  if (!tx.signatures[0] || tx.signatures[0].every((b) => b === 0)) {
    return Response.json({ error: "Transaction is not signed" }, { status: 400 });
  }
  const conn = connection();
  let signature: string;
  try {
    signature = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: false, maxRetries: 3, preflightCommitment: "confirmed" });
  } catch (e) {
    return Response.json({ error: friendly(e) }, { status: 422 });
  }
  const status = await waitFor(signature);
  if (status === "timeout") return Response.json({ signature, error: "Still confirming. Check the explorer in a moment." }, { status: 202 });
  if (status !== "ok") return Response.json({ signature, error: status }, { status: 422 });
  return Response.json({ signature });
}

/** Poll a signature's status (for wallets that send themselves). */
export async function GET(req: Request) {
  const sig = new URL(req.url).searchParams.get("sig");
  if (!sig) return Response.json({ error: "Missing sig" }, { status: 400 });
  const status = await waitFor(sig, 30_000);
  if (status === "ok") return Response.json({ signature: sig });
  return Response.json({ signature: sig, error: status === "timeout" ? "Still confirming." : status }, { status: status === "timeout" ? 202 : 422 });
}

async function waitFor(signature: string, timeoutMs = 45_000): Promise<"ok" | "timeout" | string> {
  const conn = connection();
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const { value } = await conn.getSignatureStatuses([signature]);
      const s = value[0];
      if (s?.err) return friendly({ message: JSON.stringify(s.err) });
      if (s && (s.confirmationStatus === "confirmed" || s.confirmationStatus === "finalized")) return "ok";
    } catch {
      /* transient RPC error: keep polling */
    }
    await new Promise((r) => setTimeout(r, 900));
  }
  return "timeout";
}

function friendly(e: unknown): string {
  const mapped = mapAnchorError(e);
  if (mapped?.name === "SlippageExceeded") return "The price moved before your trade landed. Try again.";
  if (mapped?.name === "MarketExpired") return "Trading has closed on this market.";
  if (mapped) return mapped.msg ?? mapped.name;
  const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
  if (/insufficient funds|0x1\b/i.test(msg)) return "Not enough funds for this transaction.";
  if (/Blockhash not found|block height exceeded/i.test(msg)) return "The transaction expired. Try again.";
  return msg.length > 200 ? msg.slice(0, 200) + "…" : msg;
}
