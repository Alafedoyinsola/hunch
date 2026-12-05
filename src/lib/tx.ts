/**
 * Transaction builders. ONE code path for every surface: the Solana Actions
 * (Blinks) endpoints, the in-app trade panel and the burner wallet all get
 * their transactions from these functions, served by /api/actions/*.
 */
import {
  ComputeBudgetProgram,
  type Keypair,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
  type Connection,
} from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PmAmmClient, PROTOCOL_DAO, randomU48 } from "@pm-amm/sdk";
import { PROGRAM_ID, REGISTRY, TAPE, USDC_MINT } from "./config";
import { encodeMeta, type HunchMeta } from "./meta";
import { NAME_PREFIX, nameProblem, normalizeName } from "./names";
import { curveOf, type MarketView } from "./market";
import { quoteBuy, quoteSell, withSlippage, type BuyQuote, type SellQuote, type Side } from "./pm-math";

export const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

/** The swap instruction solves the curve on-chain (measured ~700k CU). */
const SWAP_CU = 1_000_000; // measured ~700k for a swap
const CREATE_CU = 1_400_000; // init + deposit + memo measured 0.65–0.93M; use the per-tx max
const DEFAULT_SLIPPAGE_BPS = 300;
const MIN_DURATION_SECS = 600;

export class TxError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export function readClient(connection: Connection): PmAmmClient {
  return PmAmmClient.readOnly(connection, PROGRAM_ID, USDC_MINT);
}

export function memoIx(signer: PublicKey, text: string): TransactionInstruction {
  return new TransactionInstruction({
    programId: MEMO_PROGRAM_ID,
    keys: [{ pubkey: signer, isSigner: true, isWritable: false }],
    data: Buffer.from(text, "utf8"),
  });
}

/**
 * Compute-budget instruction carrying a read-only discovery tag (see
 * REGISTRY / TAPE in config). The ComputeBudget program ignores extra accounts.
 */
function budgetIx(units: number, tag?: PublicKey): TransactionInstruction {
  const ix = ComputeBudgetProgram.setComputeUnitLimit({ units });
  if (tag) ix.keys.push({ pubkey: tag, isSigner: false, isWritable: false });
  return ix;
}

function ata(mint: PublicKey, owner: PublicKey, offCurve = false): PublicKey {
  return getAssociatedTokenAddressSync(mint, owner, offCurve);
}

function ensureAta(payer: PublicKey, owner: PublicKey, mint: PublicKey): TransactionInstruction {
  return createAssociatedTokenAccountIdempotentInstruction(payer, ata(mint, owner, true), owner, mint);
}

async function compile(connection: Connection, payer: PublicKey, ixs: TransactionInstruction[]): Promise<VersionedTransaction> {
  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  const msg = new TransactionMessage({ payerKey: payer, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message();
  const size = txSize(msg.serialize().length, msg.header.numRequiredSignatures);
  if (size > 1232) throw new TxError(`Transaction too large (${size} bytes)`, 500);
  return new VersionedTransaction(msg);
}

/** Wire size: compact-u16 signature count + 64 bytes per signature + message. */
export function txSize(messageBytes: number, signatures: number): number {
  return (signatures < 128 ? 1 : 2) + 64 * signatures + messageBytes;
}

export function encodeTx(tx: VersionedTransaction): string {
  return Buffer.from(tx.serialize()).toString("base64");
}

// ---------------------------------------------------------------------------
// Balances (for friendly errors before the wallet ever sees a transaction)
// ---------------------------------------------------------------------------

export async function tokenBalance(connection: Connection, owner: PublicKey, mint: PublicKey): Promise<number> {
  try {
    const r = await connection.getTokenAccountBalance(ata(mint, owner), "confirmed");
    return Number(r.value.amount);
  } catch {
    return 0;
  }
}

async function requireSol(connection: Connection, owner: PublicKey, lamports = 5_000_000): Promise<void> {
  const bal = await connection.getBalance(owner, "confirmed");
  if (bal < lamports) {
    throw new TxError("You need a little devnet SOL for fees. Grab free test funds on Hunch (Wallet → Get test funds).", 422);
  }
}

// ---------------------------------------------------------------------------
// Trade
// ---------------------------------------------------------------------------

export interface BuyTx {
  tx: VersionedTransaction;
  quote: BuyQuote;
}

export async function buildBuyTx(
  connection: Connection,
  market: MarketView,
  user: PublicKey,
  side: Side,
  amountRaw: number,
  slippageBps = DEFAULT_SLIPPAGE_BPS,
): Promise<BuyTx> {
  const now = Math.floor(Date.now() / 1000);
  let quote: BuyQuote;
  try {
    quote = quoteBuy(curveOf(market), side, amountRaw, now);
  } catch (e) {
    throw new TxError((e as Error).message, 422);
  }
  const [usdc] = await Promise.all([tokenBalance(connection, user, USDC_MINT), requireSol(connection, user)]);
  if (usdc < amountRaw) {
    throw new TxError(
      `You have $${(usdc / 1e6).toFixed(2)} test USDC; this trade needs $${(amountRaw / 1e6).toFixed(2)}. Get free test USDC on Hunch.`,
      422,
    );
  }
  const client = readClient(connection);
  const marketPk = new PublicKey(market.pda);
  const yesMint = new PublicKey(market.yesMint);
  const noMint = new PublicKey(market.noMint);
  const authority = new PublicKey(market.authority);
  const ixs: TransactionInstruction[] = [
    budgetIx(SWAP_CU, TAPE),
    // swap requires BOTH outcome ATAs, the DAO fee ATA and the creator fee ATA
    ensureAta(user, user, yesMint),
    ensureAta(user, user, noMint),
    ensureAta(user, PROTOCOL_DAO, USDC_MINT),
  ];
  if (!authority.equals(user)) ixs.push(ensureAta(user, authority, USDC_MINT));
  ixs.push(
    await client.ix.swap({
      signer: user,
      market: marketPk,
      direction: side === "yes" ? "usdcToYes" : "usdcToNo",
      amountIn: quote.amountIn,
      minOutput: withSlippage(quote.sharesOut, slippageBps),
      creatorAuthority: authority,
      collateralMint: USDC_MINT,
    }),
  );
  return { tx: await compile(connection, user, ixs), quote };
}

export interface SellTx {
  tx: VersionedTransaction;
  quote: SellQuote;
}

export async function buildSellTx(
  connection: Connection,
  market: MarketView,
  user: PublicKey,
  side: Side,
  sharesRaw: number,
  slippageBps = DEFAULT_SLIPPAGE_BPS,
): Promise<SellTx> {
  const now = Math.floor(Date.now() / 1000);
  const mint = new PublicKey(side === "yes" ? market.yesMint : market.noMint);
  const [held] = await Promise.all([tokenBalance(connection, user, mint), requireSol(connection, user)]);
  const amount = Math.min(held, Math.floor(sharesRaw));
  if (amount <= 0) throw new TxError(`You don't hold any ${side.toUpperCase()} shares in this market.`, 422);
  let quote: SellQuote;
  try {
    quote = quoteSell(curveOf(market), side, amount, now);
  } catch (e) {
    throw new TxError((e as Error).message, 422);
  }
  const client = readClient(connection);
  const authority = new PublicKey(market.authority);
  const ixs: TransactionInstruction[] = [
    budgetIx(SWAP_CU, TAPE),
    ensureAta(user, user, USDC_MINT),
    ensureAta(user, user, new PublicKey(market.yesMint)),
    ensureAta(user, user, new PublicKey(market.noMint)),
    ensureAta(user, PROTOCOL_DAO, USDC_MINT),
  ];
  if (!authority.equals(user)) ixs.push(ensureAta(user, authority, USDC_MINT));
  ixs.push(
    await client.ix.swap({
      signer: user,
      market: new PublicKey(market.pda),
      direction: side === "yes" ? "yesToUsdc" : "noToUsdc",
      amountIn: quote.sharesIn,
      minOutput: withSlippage(quote.amountOut, slippageBps),
      creatorAuthority: authority,
      collateralMint: USDC_MINT,
    }),
  );
  return { tx: await compile(connection, user, ixs), quote };
}

// ---------------------------------------------------------------------------
// Claim / resolve
// ---------------------------------------------------------------------------

export async function buildClaimTx(
  connection: Connection,
  market: MarketView,
  user: PublicKey,
): Promise<{ tx: VersionedTransaction; payout: number }> {
  if (!market.resolved) throw new TxError("This market hasn't been resolved yet.", 422);
  const winMint = new PublicKey(market.winningSide === 1 ? market.yesMint : market.noMint);
  const payout = await tokenBalance(connection, user, winMint);
  if (payout <= 0) {
    throw new TxError(`Nothing to claim: you hold no ${market.winningSide === 1 ? "YES" : "NO"} shares.`, 422);
  }
  await requireSol(connection, user, 1_000_000);
  const client = readClient(connection);
  const ixs = [
    budgetIx(400_000),
    ensureAta(user, user, USDC_MINT),
    ensureAta(user, user, new PublicKey(market.yesMint)),
    ensureAta(user, user, new PublicKey(market.noMint)),
    await client.ix.claimWinnings({ signer: user, market: new PublicKey(market.pda) }),
  ];
  return { tx: await compile(connection, user, ixs), payout };
}

export async function buildResolveTx(
  connection: Connection,
  market: MarketView,
  user: PublicKey,
  side: Side,
  /** Extra on-chain note, e.g. the price an auto-resolve used. */
  note?: string,
): Promise<VersionedTransaction> {
  if (market.resolved) throw new TxError("Already resolved.", 409);
  if (market.authority !== user.toBase58()) throw new TxError("Only the market's creator can resolve it.", 403);
  if (Date.now() / 1000 < market.endTs) throw new TxError("The market hasn't closed yet.", 422);
  const client = readClient(connection);
  const ixs = [
    budgetIx(400_000),
    await client.ix.resolveMarket({ signer: user, market: new PublicKey(market.pda), side }),
    memoIx(user, `hunch:resolve:${side}`),
    ...(note ? [memoIx(user, note)] : []),
  ];
  return compile(connection, user, ixs);
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

export interface CreateParams {
  name: string;
  meta: HunchMeta;
  durationSecs: number;
  /** YES seed price in bps, 100..9900. */
  initialPriceBps: number;
  /** Seed liquidity, raw. */
  liquidityRaw: number;
  /**
   * Auto-resolve: Hunch's resolver becomes the market's on-chain authority (so it
   * can resolve at close) and co-signs here. The creator reimburses the rent the
   * authority pays, so the resolver isn't out of pocket.
   */
  resolver?: Keypair;
}

/** Rent + fees the creator sends the resolver for an auto market (measured 0.0271 SOL of rent, plus headroom for the resolve fee). */
export const AUTO_REIMBURSE_LAMPORTS = 28_000_000;

export async function buildCreateTx(
  connection: Connection,
  user: PublicKey,
  p: CreateParams,
): Promise<{ tx: VersionedTransaction; marketId: number; marketPda: string }> {
  if (!Number.isFinite(p.durationSecs) || p.durationSecs < MIN_DURATION_SECS) throw new TxError("Markets must run for at least 10 minutes.");
  if (p.durationSecs > 366 * 86400) throw new TxError("Markets can run for at most a year.");
  if (!(p.initialPriceBps >= 100 && p.initialPriceBps <= 9900)) throw new TxError("Starting odds must be between 1% and 99%.");
  if (!(p.liquidityRaw >= 5_000_000)) throw new TxError("Seed at least $5 of liquidity so people can trade.");
  const [usdc] = await Promise.all([tokenBalance(connection, user, USDC_MINT), requireSol(connection, user, p.resolver ? 60_000_000 + AUTO_REIMBURSE_LAMPORTS : 60_000_000)]);
  if (usdc < p.liquidityRaw) {
    throw new TxError(`You have $${(usdc / 1e6).toFixed(2)} test USDC; seeding needs $${(p.liquidityRaw / 1e6).toFixed(2)}.`, 422);
  }
  const client = readClient(connection);
  const marketId = randomU48();
  const market = client.marketPda(marketId);
  // A little headroom so the deposit lands before end_ts even if the tx sits a while.
  const endTs = Math.floor(Date.now() / 1000) + p.durationSecs + 30;
  const authority = p.resolver?.publicKey ?? user;
  const ixs = [
    budgetIx(CREATE_CU, REGISTRY),
    ...(p.resolver ? [SystemProgram.transfer({ fromPubkey: user, toPubkey: authority, lamports: AUTO_REIMBURSE_LAMPORTS })] : []),
    await client.ix.initializeMarket({
      authority,
      marketId,
      endTs,
      name: p.name,
      initialPriceBps: p.initialPriceBps,
      collateralMint: USDC_MINT,
    }),
    await client.ix.depositLiquidity({ signer: user, market, amount: p.liquidityRaw, collateralMint: USDC_MINT }),
    memoIx(user, encodeMeta(p.meta, p.name)),
  ];
  const tx = await compile(connection, user, ixs);
  if (p.resolver) tx.sign([p.resolver]);
  return { tx, marketId, marketPda: market.toBase58() };
}

// ---------------------------------------------------------------------------
// Comments: a memo signed by the commenter, tagged with a per-market address
// so getSignaturesForAddress(tag) lists a market's whole thread.
// ---------------------------------------------------------------------------

export const COMMENT_PREFIX = "hunch:c:v1:";
export const COMMENT_MAX = 280;

/** Deterministic, off-curve tag address for a market's comment thread. */
export function commentTag(marketId: string): PublicKey {
  return PublicKey.findProgramAddressSync([Buffer.from("hunch-comments"), Buffer.from(marketId)], MEMO_PROGRAM_ID)[0];
}

/** Trim, drop control characters and collapse whitespace. */
export function cleanComment(raw: string): string {
  return Array.from(raw, (c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? " " : c))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

export async function buildCommentTx(connection: Connection, marketId: string, user: PublicKey, text: string, side: "yes" | "no" | null): Promise<VersionedTransaction> {
  const body = cleanComment(text);
  if (!body) throw new TxError("Write something first.");
  if (Array.from(body).length > COMMENT_MAX) throw new TxError(`Keep it under ${COMMENT_MAX} characters.`);
  // ASCII-only JSON: the Memo program logs non-ASCII very expensively (a few
  // emoji can exhaust 1.4M CU), while \u escapes cost about the same as text.
  const memo = COMMENT_PREFIX + asciiJson(side ? { t: body, s: side } : { t: body });
  if (memo.length > COMMENT_MEMO_MAX) throw new TxError("That take is too long for one Solana memo (emoji and accented letters take extra space). Trim it a little.");
  await requireSol(connection, user, 20_000);
  return compile(connection, user, [budgetIx(600_000, commentTag(marketId)), memoIx(user, memo)]);
}

/** Largest comment memo that keeps the transaction under 1,232 bytes and well inside the CU limit. */
const COMMENT_MEMO_MAX = 760;

function asciiJson(value: unknown): string {
  return JSON.stringify(value).replace(/[\u007f-￿]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
}

// ---------------------------------------------------------------------------
// Usernames

/** Tag address every username claim carries, so the list rebuilds from chain. */
export const NAMES_TAG = PublicKey.findProgramAddressSync([Buffer.from("hunch-names")], MEMO_PROGRAM_ID)[0];

/** A memo signed by `user` claiming `raw` as their name ("" clears it). */
export async function buildNameTx(connection: Connection, user: PublicKey, raw: string): Promise<VersionedTransaction> {
  const name = normalizeName(raw);
  if (name) {
    const problem = nameProblem(name);
    if (problem) throw new TxError(problem);
  }
  await requireSol(connection, user, 20_000);
  return compile(connection, user, [budgetIx(100_000, NAMES_TAG), memoIx(user, NAME_PREFIX + name)]);
}
