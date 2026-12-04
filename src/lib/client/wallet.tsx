"use client";

/**
 * One wallet API for the whole app, two kinds of wallet:
 *   • Instant wallet: a devnet burner kept in localStorage, auto-funded via
 *     the pm-AMM faucet. One tap, no extension, no popups.
 *   • Any Wallet Standard wallet (Phantom, Solflare, Backpack…).
 * Every transaction comes from the same Solana Actions endpoints the Blinks
 * use; this layer only signs and sends.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Keypair, VersionedTransaction, type PublicKey } from "@solana/web3.js";
import { useQueryClient } from "@tanstack/react-query";
import { ConnectionProvider, WalletProvider, useConnection, useWallet } from "@solana/wallet-adapter-react";
import type { WalletName } from "@solana/wallet-adapter-base";
import bs58 from "bs58";
import { PUBLIC_RPC_URL } from "../config";

const BURNER_KEY = "hunch:burner:v1";
const KIND_KEY = "hunch:wallet-kind";

export type WalletKind = "burner" | "adapter";

export interface SendResult {
  signature: string;
}

interface HunchWallet {
  publicKey: PublicKey | null;
  kind: WalletKind | null;
  /** Wallet Standard wallets detected in this browser. */
  available: { name: string; icon: string }[];
  connecting: boolean;
  connectBurner: () => Promise<PublicKey>;
  connectAdapter: (name: string) => Promise<void>;
  disconnect: () => void;
  /** Sign a base64 transaction from an Action endpoint, send it, wait for confirmation. */
  signAndSend: (txBase64: string) => Promise<SendResult>;
  /** Export the burner's secret key (base58), so it can be imported into Phantom. */
  exportBurner: () => string | null;
  modalOpen: boolean;
  setModalOpen: (open: boolean) => void;
  /** A brand-new instant wallet is waiting for its faucet transfer to confirm. */
  funding: boolean;
}

const Ctx = createContext<HunchWallet | null>(null);

export function useHunchWallet(): HunchWallet {
  const v = useContext(Ctx);
  if (!v) throw new Error("useHunchWallet outside <WalletLayer>");
  return v;
}

function loadBurner(): Keypair | null {
  try {
    const raw = localStorage.getItem(BURNER_KEY);
    return raw ? Keypair.fromSecretKey(bs58.decode(raw)) : null;
  } catch {
    return null;
  }
}

async function relay(tx: VersionedTransaction): Promise<SendResult> {
  const r = await fetch("/api/tx", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ transaction: Buffer.from(tx.serialize()).toString("base64") }),
  });
  const body = (await r.json()) as { signature?: string; error?: string };
  if (r.status === 202 && body.signature) return { signature: body.signature };
  if (!r.ok || !body.signature) throw new Error(body.error ?? "Transaction failed");
  return { signature: body.signature };
}

async function confirm(signature: string): Promise<SendResult> {
  const r = await fetch(`/api/tx?sig=${signature}`);
  const body = (await r.json()) as { error?: string };
  if (r.status === 422) throw new Error(body.error ?? "Transaction failed");
  return { signature };
}

function Inner({ children }: { children: ReactNode }) {
  const adapter = useWallet();
  const { connection } = useConnection();
  const [burner, setBurner] = useState<Keypair | null>(null);
  const [kind, setKind] = useState<WalletKind | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [funding, setFunding] = useState(false);
  const qc = useQueryClient();

  // Restore the previous session. localStorage only exists after hydration,
  // so this one-time sync from storage is exactly what an effect is for.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    const k = localStorage.getItem(KIND_KEY) as WalletKind | null;
    if (k === "burner") {
      const b = loadBurner();
      if (b) {
        setBurner(b);
        setKind("burner");
      }
    } else if (k === "adapter") {
      setKind("adapter");
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const connectBurner = useCallback(async () => {
    setConnecting(true);
    try {
      let b = loadBurner();
      const fresh = !b;
      if (!b) {
        b = Keypair.generate();
        localStorage.setItem(BURNER_KEY, bs58.encode(b.secretKey));
      }
      if (adapter.connected) await adapter.disconnect().catch(() => {});
      setBurner(b);
      setKind("burner");
      localStorage.setItem(KIND_KEY, "burner");
      if (fresh) {
        // Fund it right away, and only show a balance once the transfer has confirmed,
        // so a first-time visitor never sees a misleading $0.00. Failures are surfaced
        // in the wallet menu, which offers the faucet again.
        const owner = b.publicKey;
        setFunding(true);
        void (async () => {
          try {
            const r = await fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: owner.toBase58() }) });
            const body = (await r.json().catch(() => ({}))) as { signature?: string };
            if (r.ok && body.signature) {
              const latest = await connection.getLatestBlockhash("confirmed");
              await connection.confirmTransaction({ signature: body.signature, ...latest }, "confirmed").catch(() => {});
            }
          } finally {
            await qc.invalidateQueries({ queryKey: ["portfolio", owner.toBase58()] });
            setFunding(false);
          }
        })();
      }
      return b.publicKey;
    } finally {
      setConnecting(false);
    }
  }, [adapter, connection, qc]);

  const connectAdapter = useCallback(
    async (name: string) => {
      setConnecting(true);
      try {
        adapter.select(name as WalletName);
        setKind("adapter");
        localStorage.setItem(KIND_KEY, "adapter");
      } finally {
        setConnecting(false);
      }
    },
    [adapter],
  );

  // wallet-adapter connects after `select` once the adapter is ready.
  useEffect(() => {
    if (kind === "adapter" && adapter.wallet && !adapter.connected && !adapter.connecting) {
      adapter.connect().catch(() => {
        setKind(null);
        localStorage.removeItem(KIND_KEY);
      });
    }
  }, [kind, adapter]);

  const disconnect = useCallback(() => {
    if (kind === "adapter") void adapter.disconnect().catch(() => {});
    setKind(null);
    setBurner(null);
    localStorage.removeItem(KIND_KEY);
  }, [kind, adapter]);

  const publicKey = kind === "burner" ? (burner?.publicKey ?? null) : kind === "adapter" ? adapter.publicKey : null;

  const signAndSend = useCallback(
    async (txBase64: string): Promise<SendResult> => {
      const tx = VersionedTransaction.deserialize(Buffer.from(txBase64, "base64"));
      if (kind === "burner" && burner) {
        tx.sign([burner]);
        return relay(tx);
      }
      if (kind === "adapter" && adapter.publicKey) {
        if (adapter.signTransaction) {
          const signed = await adapter.signTransaction(tx);
          return relay(signed);
        }
        const signature = await adapter.sendTransaction(tx, connection);
        return confirm(signature);
      }
      throw new Error("Connect a wallet first");
    },
    [kind, burner, adapter, connection],
  );

  const exportBurner = useCallback(() => (burner ? bs58.encode(burner.secretKey) : null), [burner]);

  const available = useMemo(
    () =>
      adapter.wallets
        .filter((w) => w.readyState === "Installed" || w.readyState === "Loadable")
        .map((w) => ({ name: w.adapter.name, icon: w.adapter.icon })),
    [adapter.wallets],
  );

  const value: HunchWallet = {
    publicKey,
    kind: publicKey ? kind : null,
    available,
    connecting: connecting || adapter.connecting,
    connectBurner,
    connectAdapter,
    disconnect,
    signAndSend,
    exportBurner,
    modalOpen,
    setModalOpen,
    funding,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function WalletLayer({ children }: { children: ReactNode }) {
  return (
    <ConnectionProvider endpoint={PUBLIC_RPC_URL} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={[]} autoConnect={false}>
        <Inner>{children}</Inner>
      </WalletProvider>
    </ConnectionProvider>
  );
}
