import { Keypair, PublicKey } from "@solana/web3.js";
import { autoOutcome, countCrowd, isCrowd, type AutoAsset, type AutoRule } from "../auto";
import { buildResolveTx } from "../tx";
import { TEAM_WALLETS, allTrades, connection, getMarketView, listMarkets, touch } from "./chain";

/**
 * Hunch's resolver: the on-chain authority of auto-resolving markets.
 *
 * At close it reads the closing price, decides YES or NO by the market's
 * on-chain rule, and sends the resolve transaction, with the price it used in
 * a memo. It runs whenever someone loads markets (after the response is sent),
 * and from /api/cron/resolve. It's idempotent: a resolved market is skipped.
 *
 * Key: HUNCH_RESOLVER_SECRET, else HUNCH_SPONSOR_SECRET (JSON byte array).
 */
function load(): Keypair | null {
  const raw = process.env.HUNCH_RESOLVER_SECRET || process.env.HUNCH_SPONSOR_SECRET;
  if (!raw) return null;
  try {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw) as number[]));
  } catch {
    return null;
  }
}

const g = globalThis as unknown as { __hunchResolver?: Keypair | null; __hunchResolveAt?: number; __hunchResolving?: Promise<ResolveReport[]> };

export function resolverKey(): Keypair | null {
  if (g.__hunchResolver === undefined) g.__hunchResolver = load();
  return g.__hunchResolver;
}

export function resolverAddress(): PublicKey | null {
  return resolverKey()?.publicKey ?? null;
}

/** Seconds after close before resolving, so the closing candle is final. */
const SETTLE_SECS = 75;
const THROTTLE_MS = 20_000;

async function getJson(url: string): Promise<unknown> {
  const r = await fetch(url, { signal: AbortSignal.timeout(6_000), headers: { accept: "application/json" }, cache: "no-store" });
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
  return r.json();
}

/** Close of the 1-minute candle that contains `ts` (unix seconds). */
export async function closingPrice(asset: AutoAsset, ts: number): Promise<{ price: number; via: string }> {
  const minute = Math.floor(ts / 60) * 60;
  try {
    const rows = (await getJson(`https://data-api.binance.vision/api/v3/klines?symbol=${asset}USDT&interval=1m&startTime=${minute * 1000}&limit=1`)) as unknown[][];
    const row = rows?.[0];
    if (row && Number(row[0]) === minute * 1000) {
      const price = Number(row[4]);
      if (price > 0) return { price, via: `binance:${asset}USDT` };
    }
  } catch {
    // fall through to Coinbase
  }
  const iso = (s: number) => new Date(s * 1000).toISOString();
  const rows = (await getJson(`https://api.exchange.coinbase.com/products/${asset}-USD/candles?granularity=60&start=${iso(minute)}&end=${iso(minute + 60)}`)) as number[][];
  const row = rows?.find((r) => r[0] === minute);
  if (!row || !(row[4] > 0)) throw new Error(`No ${asset} price for ${iso(minute)}`);
  return { price: row[4], via: `coinbase:${asset}-USD` };
}

export interface ResolveReport {
  id: string;
  side?: "yes" | "no";
  /** The closing price, or the trader count for crowd markets. */
  price?: number;
  via?: string;
  signature?: string;
  error?: string;
}

async function resolveOne(id: string, rule: AutoRule, endTs: number, key: Keypair): Promise<ResolveReport> {
  const view = await getMarketView(id);
  if (!view || view.resolved) return { id, error: "already resolved" };
  let price: number;
  let via: string;
  if (isCrowd(rule)) {
    // Settles on itself: count this market's own traders, from chain.
    touch(view.pda);
    price = countCrowd(await allTrades(view), { endTs, exclude: new Set([...TEAM_WALLETS, key.publicKey.toBase58()]) });
    via = "chain";
  } else {
    ({ price, via } = await closingPrice(rule.asset, endTs));
  }
  const side = autoOutcome(rule, price);
  const conn = connection();
  const tx = await buildResolveTx(conn, view, key.publicKey, side, `hunch:auto:${rule.asset}=${price}@${via}`);
  tx.sign([key]);
  const signature = await conn.sendRawTransaction(tx.serialize(), { maxRetries: 3 });
  const latest = await conn.getLatestBlockhash("confirmed");
  const res = await conn.confirmTransaction({ signature, ...latest }, "confirmed");
  if (res.value.err) throw new Error(`resolve failed: ${JSON.stringify(res.value.err)}`);
  touch(view.pda);
  return { id, side, price, via, signature };
}

/** Resolve every closed, unresolved auto market this resolver owns. */
export async function resolveDue(opts: { force?: boolean } = {}): Promise<ResolveReport[]> {
  const key = resolverKey();
  if (!key) return [];
  if (g.__hunchResolving) return g.__hunchResolving;
  if (!opts.force && g.__hunchResolveAt && Date.now() - g.__hunchResolveAt < THROTTLE_MS) return [];
  g.__hunchResolveAt = Date.now();
  const me = key.publicKey.toBase58();
  g.__hunchResolving = (async () => {
    const now = Date.now() / 1000;
    const markets = await listMarkets({ keepClosedFor: 30 * 86400 });
    const due = markets.filter((m) => m.meta?.auto && !m.resolved && m.authority === me && now >= m.endTs + SETTLE_SECS);
    const out: ResolveReport[] = [];
    for (const m of due) {
      try {
        out.push(await resolveOne(m.id, m.meta!.auto!, m.endTs, key));
      } catch (e) {
        console.error("[resolver]", m.id, e);
        out.push({ id: m.id, error: (e as Error).message });
      }
    }
    return out;
  })().finally(() => {
    g.__hunchResolving = undefined;
  });
  return g.__hunchResolving;
}
