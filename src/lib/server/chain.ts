/**
 * Server-side reads. No database, no indexer: everything comes from the chain.
 *
 *   discovery ← getSignaturesForAddress(REGISTRY): every Hunch creation tx
 *   metadata  ← the Memo inside each creation tx
 *   state     ← Market accounts, fetched in one batched call
 *   trades    ← token-balance deltas of each market's transactions
 *   history   ← trades replayed through the pm-AMM curve (lib/history)
 *   live tape ← getSignaturesForAddress(TAPE): trades placed via Hunch / Blinks
 */
import {
  Connection,
  PublicKey,
  type ConfirmedSignatureInfo,
  type ParsedTransactionWithMeta,
  type PartiallyDecodedInstruction,
  type TokenBalance,
} from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { deriveMarketPda, decodeName, type MarketAccount } from "@pm-amm/sdk";
import { i80f48ToNumber } from "@pm-amm/sdk/math";
import { MEMO_PREFIX, PROGRAM_ID, REGISTRY, TAPE, USDC_MINT, serverRpcUrl } from "../config";
import { decodeMeta, type HunchMeta } from "../meta";
import { countCrowd, isCrowd } from "../auto";
import { foresightOf, type Call, type Foresight } from "../foresight";
import { priceOf, statusOf, type MarketSummary, type MarketView } from "../market";
import { priceAt, replayPrices, resample, type PricePoint, type Trade, type TradeKind } from "../history";
import { COMMENT_MAX, COMMENT_PREFIX, NAMES_TAG, cleanComment, commentTag, readClient } from "../tx";
import { NAME_PREFIX, replayClaims, type NameMap } from "../names";
import { cached, invalidate, mapLimit } from "./cache";

const g = globalThis as unknown as {
  __hunchConn?: Connection;
  __hunchTx?: Map<string, ParsedTransactionWithMeta>;
};

export function connection(): Connection {
  // Fail fast on 429 instead of web3.js's exponential backoff: callers degrade
  // gracefully (time budgets + stale cache) rather than hang a page.
  return (g.__hunchConn ??= new Connection(serverRpcUrl(), { commitment: "confirmed", disableRetryOnRateLimit: true }));
}

// ---------------------------------------------------------------------------
// Decoding
// ---------------------------------------------------------------------------

function num(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return v;
  return Number(String(v));
}

function fixed(v: unknown): number {
  return v == null ? 0 : i80f48ToNumber(v as bigint);
}

function toView(pda: PublicKey, a: MarketAccount, meta: HunchMeta | null, vaultBalance = 0): MarketView {
  const base = {
    reserveYes: fixed(a.reserveYes),
    reserveNo: fixed(a.reserveNo),
    lZero: fixed(a.lZero),
    endTs: num(a.endTs),
    lastAccrualTs: num(a.lastAccrualTs),
    totalLpShares: fixed(a.totalLpShares),
    resolved: Boolean(a.resolved),
    winningSide: num(a.winningSide) as 0 | 1 | 2,
  };
  return {
    id: String(num(a.marketId)),
    pda: pda.toBase58(),
    authority: (a.authority as PublicKey).toBase58(),
    yesMint: (a.yesMint as PublicKey).toBase58(),
    noMint: (a.noMint as PublicKey).toBase58(),
    name: decodeName(a.name as number[]),
    meta,
    startTs: num(a.startTs),
    initialPriceBps: num(a.initialPriceBps),
    vaultBalance,
    ...base,
    price: priceOf(base),
    status: statusOf(base),
  };
}

export function marketPdaFromId(id: string): PublicKey | null {
  if (!/^\d{1,16}$/.test(id)) return null;
  return deriveMarketPda(PROGRAM_ID, BigInt(id));
}

// ---------------------------------------------------------------------------
// Parsed transactions (immutable once confirmed ⇒ cached forever)
// ---------------------------------------------------------------------------

const txCache: Map<string, ParsedTransactionWithMeta> = (g.__hunchTx ??= new Map());

function debug(...args: unknown[]): void {
  if (process.env.HUNCH_DEBUG) console.warn("[hunch]", ...args);
}

/** Whether a private RPC is configured (no batch limits, generous rates). */
const PRIVATE_RPC = Boolean(process.env.SOLANA_RPC_URL);

/**
 * Fetch parsed transactions with a time budget. Confirmed transactions never
 * change, so whatever we fetch is cached forever; whatever didn't fit in the
 * budget is fetched on a later read. Pages never hang on a slow public RPC.
 */
async function parsedTxs(sigs: string[], budgetMs = 6_000): Promise<(ParsedTransactionWithMeta | null)[]> {
  const deadline = Date.now() + budgetMs;
  const missing = sigs.filter((s) => !txCache.has(s));
  const opts = { maxSupportedTransactionVersion: 0, commitment: "confirmed" } as const;
  const chunkSize = PRIVATE_RPC ? 50 : 10;
  for (let i = 0; i < missing.length && Date.now() < deadline; i += chunkSize) {
    const chunk = missing.slice(i, i + chunkSize);
    try {
      const res = await connection().getParsedTransactions(chunk, opts);
      chunk.forEach((s, j) => {
        const tx = res[j];
        if (tx) txCache.set(s, tx);
      });
    } catch (err) {
      debug("batch getParsedTransactions failed:", (err as Error).message);
      // Public RPCs often refuse JSON-RPC batches (429): fall back to single
      // requests, gently.
      await mapLimit(chunk, 2, async (s) => {
        if (Date.now() >= deadline) return;
        try {
          const tx = await connection().getParsedTransaction(s, opts);
          if (tx) txCache.set(s, tx);
        } catch (err) {
          debug("getParsedTransaction failed:", (err as Error).message);
        }
      });
    }
  }
  if (txCache.size > 60_000) txCache.clear();
  return sigs.map((s) => txCache.get(s) ?? null);
}

async function signatures(address: PublicKey, limit: number): Promise<ConfirmedSignatureInfo[]> {
  const sigs = await connection().getSignaturesForAddress(address, { limit }, "confirmed");
  return sigs.filter((s) => !s.err);
}

function instructionNames(tx: ParsedTransactionWithMeta): Set<string> {
  const names = new Set<string>();
  for (const l of tx.meta?.logMessages ?? []) {
    const m = /^Program log: Instruction: (\w+)/.exec(l);
    if (m) names.add(m[1]);
  }
  return names;
}

/** First pm-AMM instruction's account at `index` (market is #1 for init & swap). */
function pmAccount(tx: ParsedTransactionWithMeta, index: number): string | null {
  for (const ix of tx.transaction.message.instructions) {
    if (ix.programId.equals(PROGRAM_ID) && "accounts" in ix) {
      return (ix as PartiallyDecodedInstruction).accounts[index]?.toBase58() ?? null;
    }
  }
  return null;
}

function memoTexts(tx: ParsedTransactionWithMeta): string[] {
  const out: string[] = [];
  for (const ix of tx.transaction.message.instructions) {
    if ("parsed" in ix && ix.program === "spl-memo" && typeof ix.parsed === "string") out.push(ix.parsed);
  }
  return out;
}

function signerOf(tx: ParsedTransactionWithMeta): string {
  return tx.transaction.message.accountKeys.find((k) => k.signer)?.pubkey.toBase58() ?? "";
}

// ---------------------------------------------------------------------------
// Discovery
// ---------------------------------------------------------------------------

interface RegistryEntry {
  pda: string;
  createdSig: string;
  createdTs: number;
  /** Memo JSON (decoded against the on-chain name later). */
  memo: string;
}

async function registry(): Promise<Map<string, RegistryEntry>> {
  return cached("registry", 15_000, async () => {
    const sigs = await signatures(REGISTRY, 1000);
    const txs = await parsedTxs(sigs.map((s) => s.signature));
    const out = new Map<string, RegistryEntry>();
    txs.forEach((tx, i) => {
      if (!tx || tx.meta?.err || !instructionNames(tx).has("InitializeMarket")) return;
      const pda = pmAccount(tx, 1);
      const memo = memoTexts(tx).find((t) => t.includes(MEMO_PREFIX));
      if (pda && memo) out.set(pda, { pda, createdSig: sigs[i].signature, createdTs: tx.blockTime ?? 0, memo });
    });
    return out;
  });
}

async function hunchAccounts(): Promise<{ pda: PublicKey; account: MarketAccount; entry: RegistryEntry }[]> {
  return cached("hunch:accounts", 6_000, async () => {
    const reg = [...(await registry()).values()];
    const pdas = reg.map((r) => new PublicKey(r.pda));
    const client = readClient(connection());
    const accounts = pdas.length ? ((await client.program.account.market.fetchMultiple(pdas)) as (MarketAccount | null)[]) : [];
    return reg
      .map((entry, i) => ({ pda: pdas[i], account: accounts[i], entry }))
      .filter((x): x is { pda: PublicKey; account: MarketAccount; entry: RegistryEntry } => x.account != null);
  });
}

async function metaFor(pda: string, name: string): Promise<HunchMeta | null> {
  const entry = (await registry()).get(pda);
  return entry ? decodeMeta(entry.memo, name) : null;
}

// ---------------------------------------------------------------------------
// Activity
// ---------------------------------------------------------------------------

function tradeOf(tx: ParsedTransactionWithMeta, sig: string, view: Pick<MarketView, "yesMint" | "noMint" | "winningSide">): Trade | null {
  if (tx.meta?.err) return null;
  const names = instructionNames(tx);
  const signer = signerOf(tx);
  const delta = (mint: string): number => {
    const sum = (arr: TokenBalance[] | null | undefined) =>
      (arr ?? []).filter((b) => b.mint === mint && b.owner === signer).reduce((s, b) => s + Number(b.uiTokenAmount.amount), 0);
    return sum(tx.meta?.postTokenBalances) - sum(tx.meta?.preTokenBalances);
  };
  const usdc = delta(USDC_MINT.toBase58());
  const yes = delta(view.yesMint);
  const no = delta(view.noMint);
  let kind: TradeKind | null = null;
  let side: "yes" | "no" | undefined;
  let usdcAmt = Math.abs(usdc);
  let sharesAmt = 0;

  if (names.has("InitializeMarket")) {
    kind = "create";
  } else if (names.has("Swap")) {
    if (usdc < 0) {
      kind = "buy";
      side = yes > 0 ? "yes" : "no";
      sharesAmt = Math.max(yes, no);
    } else if (usdc > 0) {
      kind = "sell";
      side = yes < 0 ? "yes" : "no";
      sharesAmt = Math.abs(Math.min(yes, no));
    }
  } else if (names.has("DepositLiquidity")) {
    kind = "lp";
  } else if (names.has("ClaimWinnings")) {
    kind = "claim";
    side = yes < 0 ? "yes" : "no";
    sharesAmt = Math.abs(Math.min(yes, no));
  } else if (names.has("ResolveMarket")) {
    kind = "resolve";
    const m = memoTexts(tx).find((t) => t.includes("hunch:resolve:"));
    side = m?.endsWith("yes") ? "yes" : m?.endsWith("no") ? "no" : view.winningSide === 1 ? "yes" : view.winningSide === 2 ? "no" : undefined;
    usdcAmt = 0;
  }
  if (!kind) return null;
  return { sig, ts: tx.blockTime ?? 0, kind, side, trader: signer, usdc: usdcAmt, shares: sharesAmt };
}

/** A market's trades, newest first. */
async function activity(view: MarketView): Promise<Trade[]> {
  return cached(`activity:${view.pda}`, 10_000, async () => {
    const sigs = await signatures(new PublicKey(view.pda), 200);
    const txs = await parsedTxs(sigs.map((s) => s.signature));
    const out: Trade[] = [];
    txs.forEach((tx, i) => {
      const t = tx && tradeOf(tx, sigs[i].signature, view);
      if (t) out.push(t);
    });
    return out;
  });
}

/**
 * Every trade of a market, paging through all of its signatures (activity()
 * stops at the latest 200). Used to settle crowd markets exactly.
 */
export async function allTrades(view: MarketView, maxSigs = 5000): Promise<Trade[]> {
  const pda = new PublicKey(view.pda);
  const sigs: ConfirmedSignatureInfo[] = [];
  let before: string | undefined;
  while (sigs.length < maxSigs) {
    const page = await connection().getSignaturesForAddress(pda, { limit: 1000, before }, "confirmed");
    sigs.push(...page.filter((s) => !s.err));
    if (page.length < 1000) break;
    before = page[page.length - 1].signature;
  }
  const txs = await parsedTxs(sigs.map((s) => s.signature), 60_000);
  if (txs.some((t) => t == null)) throw new Error("Couldn't read every trade yet; will retry.");
  const out: Trade[] = [];
  txs.forEach((tx, i) => {
    const t = tx && tradeOf(tx, sigs[i].signature, view);
    if (t) out.push(t);
  });
  return out;
}

function historyOf(view: MarketView, trades: Trade[]): PricePoint[] {
  return replayPrices(trades, view, { price: view.price, now: Date.now() / 1000 });
}

function summarize(view: MarketView, trades: Trade[]): MarketSummary {
  const now = Date.now() / 1000;
  const swaps = trades.filter((t) => t.kind === "buy" || t.kind === "sell");
  const history = historyOf(view, trades);
  return {
    ...view,
    volume: swaps.reduce((s, t) => s + t.usdc, 0),
    trades: swaps.length,
    traders: new Set(swaps.map((t) => t.trader)).size,
    crowd: isCrowd(view.meta?.auto) ? countCrowd(trades, { endTs: view.endTs, exclude: TEAM_WALLETS }) : undefined,
    price24h: priceAt(history, now - 86400),
    spark: resample(history, 32, view.startTs, Math.max(view.startTs + 1, Math.min(now, view.endTs))),
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Hunch markets with activity summaries, most active first. */
export async function listMarkets(opts: { keepClosedFor?: number } = {}): Promise<MarketSummary[]> {
  const keep = opts.keepClosedFor ?? 14 * 86400;
  return cached(`list:${keep}`, 8_000, async () => {
    const now = Date.now() / 1000;
    const rows = (await hunchAccounts()).filter((r) => num(r.account.endTs) > now - keep || !r.account.resolved);
    const vaults = await vaultBalances(rows.map((r) => r.pda));
    const out = await mapLimit(rows, 4, async (r, i) => {
      const name = decodeName(r.account.name as number[]);
      const view = toView(r.pda, r.account, decodeMeta(r.entry.memo, name), vaults[i]);
      const trades = await activity(view).catch(() => [] as Trade[]);
      return summarize(view, trades);
    });
    return out;
  });
}

/** Collateral in each market's vault, in one batched read (SPL amount: u64 LE at byte 64). */
async function vaultBalances(pdas: PublicKey[]): Promise<number[]> {
  if (!pdas.length) return [];
  const client = readClient(connection());
  try {
    const infos = await connection().getMultipleAccountsInfo(pdas.map((p) => client.marketVault(p)));
    return infos.map((a) => (a && a.data.length >= 72 ? Number(a.data.readBigUInt64LE(64)) : 0));
  } catch {
    return pdas.map(() => 0);
  }
}

export interface MarketDetail extends MarketSummary {
  history: PricePoint[];
  tape: Trade[];
  /** Created through Hunch (has on-chain metadata). */
  native: boolean;
}

/** One market (Hunch or any other pm-AMM USDC market) with full activity. */
export async function getMarket(id: string): Promise<MarketDetail | null> {
  const draft = await getMarketView(id);
  if (!draft) return null;
  const pda = new PublicKey(draft.pda);
  const [trades, vaultBalance] = await Promise.all([
    activity(draft).catch(() => [] as Trade[]),
    cached(`vault:${draft.pda}`, 6_000, async () => {
      try {
        return Number((await connection().getTokenAccountBalance(readClient(connection()).marketVault(pda))).value.amount);
      } catch {
        return 0;
      }
    }),
  ]);
  const view = { ...draft, vaultBalance };
  return { ...summarize(view, trades), history: historyOf(view, trades), tape: trades.slice(0, 80), native: view.meta != null };
}

/** Market state only (cheap): for building transactions and Blink cards. */
export async function getMarketView(id: string): Promise<MarketView | null> {
  const pda = marketPdaFromId(id);
  if (!pda) return null;
  const account = await cached(`market:${pda.toBase58()}`, 2_500, async () => {
    return (await readClient(connection()).fetchMarket(pda)) as MarketAccount | null;
  });
  if (!account) return null;
  if (!(account.collateralMint as PublicKey).equals(USDC_MINT)) return null;
  const name = decodeName(account.name as number[]);
  const meta = await metaFor(pda.toBase58(), name).catch(() => null);
  return toView(pda, account, meta);
}

/** Drop cached state after a transaction lands, so the next read is fresh. */
export function touch(pda: string): void {
  invalidate(`market:${pda}`);
  invalidate(`activity:${pda}`);
  invalidate(`vault:${pda}`);
  invalidate("hunch:accounts");
  invalidate("list:");
  invalidate("tape");
}

export function touchRegistry(): void {
  invalidate("registry");
  invalidate("hunch:accounts");
  invalidate("list:");
}

export interface TapeItem extends Trade {
  marketId: string;
  question: string;
}

/** Latest trades placed through Hunch (app + Blinks), across all markets. */
export async function liveTape(limit = 30): Promise<TapeItem[]> {
  return cached("tape", 8_000, async () => {
    const [sigs, rows] = await Promise.all([signatures(TAPE, limit), hunchAccounts()]);
    const byPda = new Map(rows.map((r) => [r.pda.toBase58(), r]));
    const txs = await parsedTxs(sigs.map((s) => s.signature));
    const out: TapeItem[] = [];
    txs.forEach((tx, i) => {
      if (!tx) return;
      const pda = pmAccount(tx, 1);
      const row = pda ? byPda.get(pda) : undefined;
      if (!row) return;
      const name = decodeName(row.account.name as number[]);
      const view = toView(row.pda, row.account, null);
      const t = tradeOf(tx, sigs[i].signature, view);
      if (t && (t.kind === "buy" || t.kind === "sell")) {
        out.push({ ...t, marketId: view.id, question: decodeMeta(row.entry.memo, name)?.question ?? name });
      }
    });
    return out;
  });
}

// ---------------------------------------------------------------------------
// Portfolio
// ---------------------------------------------------------------------------

export interface Position {
  market: MarketSummary;
  side: "yes" | "no";
  shares: number;
  /** Mark-to-market value, raw. Resolved: 1 per winning share. */
  value: number;
  claimable: boolean;
}

export interface Portfolio {
  positions: Position[];
  created: MarketSummary[];
  usdc: number;
  sol: number;
}

export async function getPortfolio(owner: PublicKey): Promise<Portfolio> {
  const conn = connection();
  const [accounts, sol, markets] = await Promise.all([
    conn.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID }, "confirmed"),
    conn.getBalance(owner, "confirmed"),
    listMarkets({ keepClosedFor: 365 * 86400 }),
  ]);
  const byMint = new Map<string, { m: MarketSummary; side: "yes" | "no" }>();
  for (const m of markets) {
    byMint.set(m.yesMint, { m, side: "yes" });
    byMint.set(m.noMint, { m, side: "no" });
  }
  let usdc = 0;
  const positions: Position[] = [];
  for (const { account } of accounts.value) {
    const info = account.data.parsed?.info as { mint: string; tokenAmount: { amount: string } } | undefined;
    if (!info) continue;
    const amount = Number(info.tokenAmount.amount);
    if (info.mint === USDC_MINT.toBase58()) usdc += amount;
    const hit = byMint.get(info.mint);
    if (!hit || amount <= 0) continue;
    const { m, side } = hit;
    const won = m.resolved && ((m.winningSide === 1 && side === "yes") || (m.winningSide === 2 && side === "no"));
    const p = side === "yes" ? m.price : 1 - m.price;
    positions.push({
      market: m,
      side,
      shares: amount,
      value: m.resolved ? (won ? amount : 0) : Math.floor(amount * p),
      claimable: won,
    });
  }
  const me = owner.toBase58();
  return {
    positions: positions.sort((a, b) => Number(b.claimable) - Number(a.claimable) || b.value - a.value),
    created: markets.filter((m) => m.authority === me),
    usdc,
    sol,
  };
}

// ---------------------------------------------------------------------------
// Leaderboard
// ---------------------------------------------------------------------------

export interface Leader {
  trader: string;
  /** Realized + mark-to-market profit, raw USDC. */
  pnl: number;
  volume: number;
  trades: number;
  markets: number;
  /** Buys at an average price under 30¢ (betting against the crowd). */
  contrarian: number;
  lastTs: number;
  /** Created at least one Hunch market (trades on their own markets). */
  creator: boolean;
  /** The Hunch team's own builder and test wallets: listed, never badged. */
  team: boolean;
  /** Proof of Foresight over resolved buys (markets they created excluded). */
  foresight: Foresight;
}

/** A buy whose side won: the trade behind a "Called it" card. */
export interface CalledIt {
  sig: string;
  ts: number;
  marketId: string;
  question: string;
  trader: string;
  side: "yes" | "no";
  /** Price paid per share, 0..1. */
  price: number;
  /** Raw USDC paid, and raw shares bought (each pays $1). */
  usdc: number;
  shares: number;
  /** Market odds of that side when the buy landed are `price`; resolution time if known. */
  resolvedSide: "yes" | "no";
}

/** Each buy in a resolved market, as a forecast: price paid for the side, and whether it won. */
function callsIn(m: MarketView, trades: Trade[]): (Call & { t: Trade })[] {
  if (!m.resolved || (m.winningSide !== 1 && m.winningSide !== 2)) return [];
  const winner = m.winningSide === 1 ? "yes" : "no";
  return trades
    .filter((t) => t.kind === "buy" && t.side && t.shares > 0 && t.trader !== m.authority)
    .map((t) => ({ price: t.usdc / t.shares, won: t.side === winner, t }));
}

/** Builder and test wallets. HUNCH_TEAM_WALLETS (comma-separated) adds more. */
export const TEAM_WALLETS: ReadonlySet<string> = new Set([
  "7ZwBtNvZdT4FzzXWc1ZCyx91xdK8szrWWj9E4wqod6FH",
  "2KS4uTeW6cRU2ybNHhRR4j3JbxcnPFQ2EE54jFxwDH9T",
  "BqLHJAytLZKitvfArgyncGnDDUJfR1N2aPxobifiHnqY",
  "5GQgs1g4pLfpknLffnQKSm7DtbZz4race41YspSqL1uR",
  "7DYeXniKtbUmYY3AmmTSvzysSrEfaWxAjias45NFJ18p",
  ...(process.env.HUNCH_TEAM_WALLETS ?? "").split(",").map((w) => w.trim()).filter(Boolean),
]);

/**
 * Every trader's P&L, replayed from each market's on-chain trades. Cash in and
 * out comes from buys, sells and claims; open shares are valued at the live
 * pm-AMM price (or $1 / $0 once resolved).
 */
export async function leaderboard(): Promise<Leader[]> {
  return cached("leaders", 15_000, async () => {
    const markets = await listMarkets({ keepClosedFor: 365 * 86400 });
    const creators = new Set(markets.map((m) => m.authority));
    const all = await mapLimit(markets, 4, async (m) => ({ m, trades: await activity(m).catch(() => [] as Trade[]) }));
    const by = new Map<string, Omit<Leader, "foresight"> & { seen: Set<string> }>();
    const calls = new Map<string, Call[]>();
    for (const { m, trades } of all) {
      for (const c of callsIn(m, trades)) calls.set(c.t.trader, [...(calls.get(c.t.trader) ?? []), c]);
      const pos = new Map<string, { cash: number; yes: number; no: number }>();
      for (const t of trades) {
        if (!t.side || (t.kind !== "buy" && t.kind !== "sell" && t.kind !== "claim")) continue;
        const p = pos.get(t.trader) ?? { cash: 0, yes: 0, no: 0 };
        const dir = t.kind === "buy" ? 1 : -1;
        p.cash += t.kind === "buy" ? -t.usdc : t.usdc;
        p[t.side] += dir * t.shares;
        pos.set(t.trader, p);
        const l = by.get(t.trader) ?? { trader: t.trader, pnl: 0, volume: 0, trades: 0, markets: 0, contrarian: 0, lastTs: 0, creator: creators.has(t.trader), team: TEAM_WALLETS.has(t.trader), seen: new Set<string>() };
        if (t.kind !== "claim") {
          l.volume += t.usdc;
          l.trades += 1;
          l.seen.add(m.id);
        }
        if (t.kind === "buy" && t.shares > 0 && t.usdc / t.shares < 0.3) l.contrarian += 1;
        l.lastTs = Math.max(l.lastTs, t.ts);
        by.set(t.trader, l);
      }
      for (const [trader, p] of pos) {
        const value = Math.max(0, p.yes) * m.price + Math.max(0, p.no) * (1 - m.price);
        by.get(trader)!.pnl += p.cash + value;
      }
    }
    return [...by.values()]
      .filter((l) => l.trades > 0)
      .map(({ seen, ...l }) => ({ ...l, markets: seen.size, pnl: Math.round(l.pnl), foresight: foresightOf(calls.get(l.trader) ?? []) }))
      .sort((a, b) => b.pnl - a.pnl || b.volume - a.volume);
  });
}

// ---------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------

export interface Comment {
  sig: string;
  ts: number;
  author: string;
  text: string;
  /** The side the author held when posting, if any. */
  side: "yes" | "no" | null;
}

/** A market's thread, newest first: memos tagged with its comment address. */
export async function marketComments(id: string): Promise<Comment[]> {
  return cached(`comments:${id}`, 8_000, async () => {
    const sigs = await signatures(commentTag(id), 100);
    const txs = await parsedTxs(sigs.map((s) => s.signature));
    const out: Comment[] = [];
    txs.forEach((tx, i) => {
      if (!tx) return;
      const memo = memoTexts(tx).find((t) => t.includes(COMMENT_PREFIX));
      if (!memo) return;
      try {
        const body = JSON.parse(memo.slice(memo.indexOf(COMMENT_PREFIX) + COMMENT_PREFIX.length)) as { t?: unknown; s?: unknown };
        const text = typeof body.t === "string" ? cleanComment(body.t).slice(0, COMMENT_MAX) : "";
        if (!text) return;
        out.push({ sig: sigs[i].signature, ts: tx.blockTime ?? 0, author: signerOf(tx), text, side: body.s === "yes" || body.s === "no" ? body.s : null });
      } catch {
        /* not ours */
      }
    });
    return out;
  });
}

/** Which side `owner` holds in market `m` (bigger position wins), if any. */
export async function heldSide(m: MarketView, owner: PublicKey): Promise<"yes" | "no" | null> {
  const conn = connection();
  const bal = async (mint: string) => {
    try {
      const r = await conn.getTokenAccountBalance(getAssociatedTokenAddressSync(new PublicKey(mint), owner, true), "confirmed");
      return Number(r.value.amount);
    } catch {
      return 0;
    }
  };
  const [y, n] = await Promise.all([bal(m.yesMint), bal(m.noMint)]);
  if (y <= 0 && n <= 0) return null;
  return y >= n ? "yes" : "no";
}

// ---------------------------------------------------------------------------
// Usernames
// ---------------------------------------------------------------------------

/**
 * Every wallet's current name, replayed from the claims on chain, oldest first:
 * a name held by someone else can't be taken; a new claim frees your old name.
 */
export async function nameBook(): Promise<{ byAddr: NameMap; byName: NameMap }> {
  return cached("names", 15_000, async () => {
    const sigs = await signatures(NAMES_TAG, 1000);
    const txs = await parsedTxs(sigs.map((s) => s.signature), 8_000);
    const claims: { who: string; name: string }[] = [];
    for (let i = txs.length - 1; i >= 0; i--) {
      const tx = txs[i];
      if (!tx) continue;
      const memo = memoTexts(tx).find((t) => t.includes(NAME_PREFIX));
      if (memo !== undefined) claims.push({ who: signerOf(tx), name: memo.slice(memo.indexOf(NAME_PREFIX) + NAME_PREFIX.length) });
    }
    return replayClaims(claims);
  });
}

// ---------------------------------------------------------------------------
// Profiles
// ---------------------------------------------------------------------------

export type BadgeName = "Sharp" | "Degen" | "Whale" | "Contrarian";

export interface Profile {
  address: string;
  rank: number | null;
  ranked: number;
  stats: Leader | null;
  badges: BadgeName[];
  created: MarketSummary[];
  trades: (Trade & { marketId: string; question: string })[];
  comments: (Comment & { marketId: string; question: string })[];
  positions: Position[];
  /** Winning buys, newest first: each one a shareable "Called it" card. */
  called: CalledIt[];
}

/** Badge winners among traders (creators and team excluded), same rules as /leaders. */
export function badgeWinners(leaders: Leader[]): Record<BadgeName, string | undefined> {
  const players = leaders.filter((l) => !l.creator && !l.team);
  const top = (xs: Leader[], by: (l: Leader) => number) => [...xs].sort((a, b) => by(b) - by(a))[0]?.trader;
  return {
    Sharp: players.find((l) => l.pnl > 0)?.trader,
    Degen: top(players, (l) => l.trades),
    Whale: top(players, (l) => l.volume),
    Contrarian: top(players.filter((l) => l.contrarian > 0), (l) => l.contrarian),
  };
}

/** Everything one wallet has done on Hunch, rebuilt from chain. */
export async function getProfile(owner: PublicKey): Promise<Profile> {
  const address = owner.toBase58();
  return cached(`profile:${address}`, 10_000, async () => {
    const [leaders, markets, portfolio] = await Promise.all([leaderboard(), listMarkets({ keepClosedFor: 365 * 86400 }), getPortfolio(owner).catch(() => null)]);
    const q = (m: MarketView) => m.meta?.question ?? m.name;
    const [acts, threads] = await Promise.all([
      mapLimit(markets, 4, async (m) => ({ m, trades: await activity(m).catch(() => [] as Trade[]) })),
      mapLimit(markets, 4, async (m) => ({ m, comments: await marketComments(m.id).catch(() => [] as Comment[]) })),
    ]);
    const idx = leaders.findIndex((l) => l.trader === address);
    const winners = badgeWinners(leaders);
    return {
      address,
      rank: idx >= 0 ? idx + 1 : null,
      ranked: leaders.length,
      stats: idx >= 0 ? leaders[idx] : null,
      badges: (Object.keys(winners) as BadgeName[]).filter((b) => winners[b] === address),
      created: markets.filter((m) => m.authority === address).sort((a, b) => b.startTs - a.startTs),
      trades: acts
        .flatMap(({ m, trades }) => trades.filter((t) => t.trader === address && t.kind !== "create").map((t) => ({ ...t, marketId: m.id, question: q(m) })))
        .sort((a, b) => b.ts - a.ts)
        .slice(0, 50),
      comments: threads
        .flatMap(({ m, comments }) => comments.filter((c) => c.author === address).map((c) => ({ ...c, marketId: m.id, question: q(m) })))
        .sort((a, b) => b.ts - a.ts),
      positions: portfolio?.positions ?? [],
      called: acts
        .flatMap(({ m, trades }) => callsIn(m, trades).filter((c) => c.won && c.t.trader === address && paidOff(c.t)).map((c) => calledOf(m, c.t)))
        .sort((a, b) => b.ts - a.ts),
    };
  });
}

// ---------------------------------------------------------------------------
// Called it
// ---------------------------------------------------------------------------

/** A winning buy only counts as a call if it paid back more than it cost (fees included). */
function paidOff(t: Trade): boolean {
  return t.shares > t.usdc;
}

function calledOf(m: MarketView, t: Trade): CalledIt {
  return {
    sig: t.sig,
    ts: t.ts,
    marketId: m.id,
    question: m.meta?.question ?? m.name,
    trader: t.trader,
    side: t.side!,
    price: t.usdc / t.shares,
    usdc: t.usdc,
    shares: t.shares,
    resolvedSide: m.winningSide === 1 ? "yes" : "no",
  };
}

/**
 * One winning buy, read straight from its transaction: the market must be
 * resolved, the transaction must be a buy on that market, and its side must
 * have won. Anything else is null, so a "Called it" card can't be faked.
 */
export async function getCalledIt(marketId: string, sig: string): Promise<CalledIt | null> {
  if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(sig)) return null;
  const view = await getMarketView(marketId);
  if (!view || !view.resolved || (view.winningSide !== 1 && view.winningSide !== 2)) return null;
  const [tx] = await parsedTxs([sig], 8_000);
  if (!tx || pmAccount(tx, 1) !== view.pda) return null;
  const t = tradeOf(tx, sig, view);
  if (!t || t.kind !== "buy" || !t.side || !(t.shares > 0)) return null;
  if (t.side !== (view.winningSide === 1 ? "yes" : "no") || !paidOff(t)) return null;
  return calledOf(view, t);
}
