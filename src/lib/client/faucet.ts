"use client";

import { useCallback, useState } from "react";
import { useRefreshAfterTx } from "./api";
import { useToast } from "./toast";
import { useHunchWallet } from "./wallet";

/** Test USDC (and fee SOL) from the pm-AMM devnet faucet, via our proxy. */
export function useFaucet() {
  const w = useHunchWallet();
  const toast = useToast();
  const refresh = useRefreshAfterTx();
  const [funding, setFunding] = useState(false);

  const fund = useCallback(async () => {
    if (!w.publicKey) return w.setModalOpen(true);
    setFunding(true);
    try {
      const r = await fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: w.publicKey.toBase58() }) });
      const body = (await r.json()) as { error?: string; amount?: number; sol?: number };
      if (!r.ok) throw new Error(body.error ?? "Faucet unavailable");
      toast.push({ kind: "success", title: `+${body.amount ?? 1000} test USDC`, body: body.sol ? `and ${body.sol} devnet SOL for fees.` : undefined });
      await refresh();
    } catch (e) {
      toast.push({ kind: "error", title: "Faucet said no", body: (e as Error).message });
    } finally {
      setFunding(false);
    }
  }, [w, toast, refresh]);

  return { fund, funding };
}
