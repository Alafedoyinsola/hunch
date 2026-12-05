import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { connection } from "./chain";

/**
 * Devnet SOL for fees, sent from Hunch's sponsor key (HUNCH_SPONSOR_SECRET).
 * Used by the faucet (when the upstream faucet skips SOL) and by the
 * "Get SOL for fees" button. Only wallets that are actually low get any, each
 * wallet waits between grants, and there's a shared hourly cap, so the sponsor
 * can't be drained.
 */
export const GAS_AMOUNT = 0.02 * LAMPORTS_PER_SOL;
/** Wallets at or above this already have enough for many trades. */
export const GAS_LOW = 0.01 * LAMPORTS_PER_SOL;
const COOLDOWN_MS = 6 * 3_600_000;
const MAX_PER_HOUR = 120;

type State = { hour: number; count: number; last: Map<string, number> };
const g = globalThis as unknown as { __hunchGas?: State };

function sponsor(): Keypair | null {
  const raw = process.env.HUNCH_SPONSOR_SECRET;
  if (!raw) return null;
  try {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw) as number[]));
  } catch {
    return null;
  }
}

export type GasResult =
  | { ok: true; sol: number; signature: string; via: "sponsor" | "airdrop" }
  | { ok: false; reason: "enough" | "cooldown" | "busy" | "unavailable"; message: string; balance?: number; retryAt?: number };

export async function sendGas(wallet: PublicKey): Promise<GasResult> {
  const conn = connection();
  const addr = wallet.toBase58();
  const balance = await conn.getBalance(wallet, "confirmed");
  if (balance >= GAS_LOW) {
    return { ok: false, reason: "enough", balance: balance / LAMPORTS_PER_SOL, message: `You have ${(balance / LAMPORTS_PER_SOL).toFixed(3)} SOL, enough for plenty of trades.` };
  }
  const hour = Math.floor(Date.now() / 3_600_000);
  const s = (g.__hunchGas ??= { hour, count: 0, last: new Map() });
  if (s.hour !== hour) Object.assign(s, { hour, count: 0 });
  const last = s.last.get(addr);
  if (last && Date.now() - last < COOLDOWN_MS) {
    const retryAt = last + COOLDOWN_MS;
    const hrs = Math.ceil((retryAt - Date.now()) / 3_600_000);
    return { ok: false, reason: "cooldown", retryAt, message: `This wallet got SOL recently. Try again in about ${hrs} hour${hrs === 1 ? "" : "s"}.` };
  }
  if (s.count >= MAX_PER_HOUR) return { ok: false, reason: "busy", message: "Lots of requests right now. Try again in a few minutes." };

  s.count++;
  s.last.set(addr, Date.now());
  const key = sponsor();
  try {
    if (key && (await conn.getBalance(key.publicKey, "confirmed")) > GAS_AMOUNT + 10_000) {
      const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
      const tx = new Transaction({ feePayer: key.publicKey, blockhash, lastValidBlockHeight }).add(SystemProgram.transfer({ fromPubkey: key.publicKey, toPubkey: wallet, lamports: GAS_AMOUNT }));
      tx.sign(key);
      const signature = await conn.sendRawTransaction(tx.serialize());
      await conn.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, "confirmed");
      return { ok: true, sol: GAS_AMOUNT / LAMPORTS_PER_SOL, signature, via: "sponsor" };
    }
    // No sponsor (or it's empty): fall back to the public devnet airdrop.
    const amount = 0.1 * LAMPORTS_PER_SOL;
    const signature = await conn.requestAirdrop(wallet, amount);
    const latest = await conn.getLatestBlockhash("confirmed");
    await conn.confirmTransaction({ signature, ...latest }, "confirmed");
    return { ok: true, sol: amount / LAMPORTS_PER_SOL, signature, via: "airdrop" };
  } catch (e) {
    console.error("[gas]", e);
    s.last.delete(addr); // didn't arrive: don't make them wait
    return { ok: false, reason: "unavailable", message: "Couldn't send SOL right now. Try again in a minute, or use faucet.solana.com." };
  }
}
