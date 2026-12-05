import { PublicKey } from "@solana/web3.js";
import { CLUSTER } from "@/lib/config";
import { sendGas } from "@/lib/server/sponsor";

/** "Get SOL for fees": a little devnet SOL for wallets that are running low. */
export async function POST(req: Request) {
  if (CLUSTER !== "devnet") return Response.json({ error: "Devnet only" }, { status: 404 });
  let wallet: PublicKey;
  try {
    wallet = new PublicKey(((await req.json()) as { wallet?: string }).wallet ?? "");
  } catch {
    return Response.json({ error: "Invalid wallet" }, { status: 400 });
  }
  const r = await sendGas(wallet);
  if (r.ok) return Response.json(r);
  const status = r.reason === "enough" ? 200 : r.reason === "unavailable" ? 502 : 429;
  return Response.json({ ...r, error: r.message }, { status });
}
