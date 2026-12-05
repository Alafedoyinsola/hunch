"use client";

import { useCallback, useState } from "react";
import { useConnection } from "@solana/wallet-adapter-react";
import { useRefreshAfterTx } from "./api";
import { useToast } from "./toast";
import { useHunchWallet } from "./wallet";

/** Test USDC (and fee SOL) from the pm-AMM devnet faucet, via our proxy. */
export function useFaucet() {
  const w = useHunchWallet();
  const toast = useToast();
  const refresh = useRefreshAfterTx();
  const { connection } = useConnection();
  const [funding, setFunding] = useState(false);

  const fund = useCallback(async () => {
    if (!w.publicKey) return w.setModalOpen(true);
    setFunding(true);
    try {
      const r = await fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: w.publicKey.toBase58() }) });
      const body = (await r.json()) as { error?: string; amount?: number; sol?: number; signature?: string; solSponsored?: boolean };
      if (!r.ok && body.solSponsored) {
        // No USDC this time (hourly limit), but fees are covered so trading works.
        toast.push({ kind: "success", title: `+${body.sol} devnet SOL for fees`, body: body.error });
        await refresh();
        return;
      }
      if (!r.ok) throw new Error(body.error ?? "Faucet unavailable");
      if (body.signature) {
        // Wait for the transfer, so the refreshed balance already includes it.
        const latest = await connection.getLatestBlockhash("confirmed");
        await connection.confirmTransaction({ signature: body.signature, ...latest }, "confirmed").catch(() => {});
      }
      toast.push({ kind: "success", title: `+${body.amount ?? 1000} test USDC`, body: body.sol ? `and ${body.sol} devnet SOL for fees.` : undefined });
      await refresh();
    } catch (e) {
      toast.push({ kind: "error", title: "Faucet said no", body: (e as Error).message });
    } finally {
      setFunding(false);
    }
  }, [w, toast, refresh, connection]);

  return { fund, funding };
}

/** "Get SOL for fees": a little devnet SOL when the wallet runs low. */
export function useGas() {
  const w = useHunchWallet();
  const toast = useToast();
  const refresh = useRefreshAfterTx();
  const [busy, setBusy] = useState(false);

  const request = useCallback(async () => {
    if (!w.publicKey) return w.setModalOpen(true);
    setBusy(true);
    try {
      const r = await fetch("/api/gas", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: w.publicKey.toBase58() }) });
      const body = (await r.json().catch(() => ({}))) as { ok?: boolean; sol?: number; reason?: string; message?: string; error?: string };
      if (body.ok) {
        toast.push({ kind: "success", title: `+${body.sol} devnet SOL`, body: "Fees covered. You're good to trade." });
        await refresh();
      } else if (body.reason === "enough") {
        toast.push({ kind: "info", title: "You're covered", body: body.message });
      } else {
        toast.push({ kind: "error", title: "No SOL this time", body: body.message ?? body.error ?? "Try again shortly." });
      }
    } catch {
      toast.push({ kind: "error", title: "No SOL this time", body: "Couldn't reach the server. Try again." });
    } finally {
      setBusy(false);
    }
  }, [w, toast, refresh]);

  return { request, busy };
}
