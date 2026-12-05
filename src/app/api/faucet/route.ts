import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { CLUSTER, FAUCET_URL } from "@/lib/config";
import { connection } from "@/lib/server/chain";

/**
 * Devnet test funds: proxies the pm-AMM faucet (1,000 mUSDC + a little SOL,
 * once per wallet per hour). Same-origin, so the browser never hits CORS.
 *
 * When the upstream faucet skips SOL (its reserve runs low), Hunch tops the
 * wallet up with a little devnet SOL from a sponsor key so fees and token
 * accounts are covered. Capped per wallet and per hour.
 */
const TOP_UP = 0.02 * LAMPORTS_PER_SOL;
const MIN_SOL = 0.01 * LAMPORTS_PER_SOL;
const MAX_PER_HOUR = 60;
const g = globalThis as unknown as { __hunchTopUps?: { hour: number; count: number; wallets: Set<string> } };

function sponsor(): Keypair | null {
  const raw = process.env.HUNCH_SPONSOR_SECRET;
  if (!raw) return null;
  try {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw) as number[]));
  } catch {
    return null;
  }
}

async function topUp(wallet: PublicKey): Promise<{ sol: number; signature?: string } | null> {
  const key = sponsor();
  if (!key) return null;
  const hour = Math.floor(Date.now() / 3_600_000);
  const s = (g.__hunchTopUps ??= { hour, count: 0, wallets: new Set() });
  if (s.hour !== hour) Object.assign(s, { hour, count: 0 });
  if (s.count >= MAX_PER_HOUR || s.wallets.has(wallet.toBase58())) return null;
  const conn = connection();
  if ((await conn.getBalance(wallet, "confirmed")) >= MIN_SOL) return null;
  s.count++;
  s.wallets.add(wallet.toBase58());
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: key.publicKey, blockhash, lastValidBlockHeight }).add(SystemProgram.transfer({ fromPubkey: key.publicKey, toPubkey: wallet, lamports: TOP_UP }));
  tx.sign(key);
  const signature = await conn.sendRawTransaction(tx.serialize());
  await conn.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, "confirmed");
  return { sol: TOP_UP / LAMPORTS_PER_SOL, signature };
}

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
    const t = await topUp(wallet).catch((e) => {
      console.error("[faucet] top-up", e);
      return null;
    });
    if (t) {
      body = { ...body, sol: t.sol, solSponsored: true, solSignature: t.signature };
      if (status >= 400 && status !== 429) status = 200;
    }
  }
  return Response.json(body, { status });
}
