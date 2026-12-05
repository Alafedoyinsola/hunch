import { PublicKey } from "@solana/web3.js";
import { CLUSTER, FAUCET_URL } from "@/lib/config";
import { sendGas } from "@/lib/server/sponsor";

/**
 * Devnet test funds: proxies the pm-AMM faucet (1,000 mUSDC + a little SOL,
 * once per wallet per hour). Same-origin, so the browser never hits CORS.
 *
 * When the upstream faucet skips SOL (its reserve runs low), Hunch tops the
 * wallet up with a little devnet SOL from a sponsor key so fees and token
 * accounts are covered (see lib/server/sponsor).
 */
export async function POST(req: Request) {
  if (CLUSTER !== "devnet") return Response.json({ error: "Faucet is devnet-only" }, { status: 404 });
  let wallet: PublicKey;
  try {
    wallet = new PublicKey(((await req.json()) as { wallet?: string }).wallet ?? "");
  } catch {
    return Response.json({ error: "Invalid wallet" }, { status: 400 });
  }
  let body: Record<string, unknown> = {};
  let status = 502;
  try {
    const r = await fetch(FAUCET_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ wallet: wallet.toBase58() }),
      signal: AbortSignal.timeout(30_000),
    });
    body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    status = r.status;
  } catch {
    body = { error: "The faucet didn't answer. Try again shortly." };
  }
  // Upstream gave no SOL (or failed): cover fees ourselves so the first trade works.
  if (!(Number(body.sol) > 0)) {
    const t = await sendGas(wallet).catch((e) => {
      console.error("[faucet] top-up", e);
      return null;
    });
    if (t?.ok) {
      body = { ...body, sol: t.sol, solSponsored: true, solSignature: t.signature };
      if (status >= 400 && status !== 429) status = 200;
    }
  }
  return Response.json(body, { status });
}
