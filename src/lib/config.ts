import { PublicKey } from "@solana/web3.js";

/**
 * Cluster configuration. Hunch runs on devnet against the public pm-AMM
 * deployment (same program id as mainnet; only the collateral mint differs).
 */
export const CLUSTER = (process.env.NEXT_PUBLIC_CLUSTER ?? "devnet") as "devnet" | "mainnet-beta";

export const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");

export const USDC_MINT = new PublicKey(
  CLUSTER === "mainnet-beta"
    ? "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
    : "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ",
);

export const USDC_DECIMALS = 6;
export const MICRO = 1_000_000;

/** Browser RPC. Falls back to the public endpoint (rate-limited). */
export const PUBLIC_RPC_URL =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL ??
  (CLUSTER === "mainnet-beta" ? "https://api.mainnet-beta.solana.com" : "https://api.devnet.solana.com");

/** Server RPC: prefer a private endpoint (Helius / OrbitFlare) when set. */
export function serverRpcUrl(): string {
  return process.env.SOLANA_RPC_URL ?? PUBLIC_RPC_URL;
}

/** CAIP-2 chain id used in the Solana Actions `X-Blockchain-Ids` header. */
export const BLOCKCHAIN_ID =
  CLUSTER === "mainnet-beta"
    ? "solana:5eykt4UsFv8P8NJdTREpY1vzQKqZKvdp"
    : "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1";

export const ACTION_VERSION = "2.4";

/** Faucet operated by the pm-AMM team: 1,000 mUSDC (+ a SOL drip) per wallet per hour. */
export const FAUCET_URL = "https://pm-amm-devnet.vercel.app/api/faucet";

/**
 * Discovery tag. Every Hunch creation transaction lists this address as an
 * extra read-only account on its ComputeBudget instruction (the program
 * ignores it; no write lock, no cost). One `getSignaturesForAddress(REGISTRY)`
 * then finds every Hunch market among the thousands on the pm-AMM program.
 * = sha256("hunch:registry:v1"); nobody holds its key.
 */
export const REGISTRY = new PublicKey(
  process.env.NEXT_PUBLIC_HUNCH_REGISTRY ?? "DzvNYyzCBr1G8S9RKAJghiEupkaw9DBkqCTLQ9udaAMu",
);

/** Same trick for trades placed through Hunch (app or Blink): the global tape. = sha256("hunch:tape:v1"). */
export const TAPE = new PublicKey(process.env.NEXT_PUBLIC_HUNCH_TAPE ?? "5xFQLoFx7WFfwnpMRTYenYpknNZyyWa7YrnUCD2u4CVG");

/** Prefix of the memo that carries a Hunch market's metadata on-chain. */
export const MEMO_PREFIX = "hunch:v1:";

export const SITE_NAME = "Hunch";
export const SITE_TAGLINE = "Every take is a market.";

/** Absolute site origin, used for Blink links and OG images. */
export function siteUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  // VERCEL_* vars are server-only; in the browser the page's own origin is the truth.
  if (typeof window !== "undefined") return window.location.origin;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

export function explorerTx(sig: string): string {
  return `https://solscan.io/tx/${sig}${CLUSTER === "devnet" ? "?cluster=devnet" : ""}`;
}

export function explorerAccount(addr: string): string {
  return `https://solscan.io/account/${addr}${CLUSTER === "devnet" ? "?cluster=devnet" : ""}`;
}
