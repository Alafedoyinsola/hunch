import { PublicKey } from "@solana/web3.js";
import { CLUSTER, FAUCET_URL } from "@/lib/config";

/**
 * Devnet test funds: proxies the pm-AMM faucet (1,000 mUSDC + a little SOL,
 * once per wallet per hour). Same-origin, so the browser never hits CORS.
 */
export async function POST(req: Request) {
  if (CLUSTER !== "devnet") return Response.json({ error: "Faucet is devnet-only" }, { status: 404 });
  let wallet: string;
  try {
    wallet = new PublicKey(((await req.json()) as { wallet?: string }).wallet ?? "").toBase58();
  } catch {
    return Response.json({ error: "Invalid wallet" }, { status: 400 });
  }
  try {
    const r = await fetch(FAUCET_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ wallet }),
      signal: AbortSignal.timeout(30_000),
    });
    const body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    return Response.json(body, { status: r.status });
  } catch {
    return Response.json({ error: "The faucet didn't answer. Try again shortly." }, { status: 502 });
  }
}
