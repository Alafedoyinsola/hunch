"use client";

import { useCallback, useState } from "react";
import { explorerTx } from "../config";
import type { ActionPostResponse } from "../actions";
import { useHunchWallet } from "./wallet";
import { useToast } from "./toast";
import { useRefreshAfterTx } from "./api";
import { confetti } from "./confetti";

export interface RunOptions {
  /** Action endpoint (same URLs the Blinks use), plus optional JSON fields. */
  url: string;
  body?: Record<string, unknown>;
  pending: string;
  success: string;
  marketId?: string;
}

/**
 * The single write path of the app, identical to a Blink client:
 * POST the Action → sign + send → confirm → POST the chained `next` link.
 */
export function useAction() {
  const wallet = useHunchWallet();
  const toast = useToast();
  const refresh = useRefreshAfterTx();
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async (o: RunOptions): Promise<(ActionPostResponse & Record<string, unknown>) | null> => {
      if (!wallet.publicKey) {
        wallet.setModalOpen(true);
        return null;
      }
      setBusy(true);
      const id = toast.push({ kind: "pending", title: o.pending, body: "Preparing transaction…" });
      try {
        const r = await fetch(o.url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...o.body, account: wallet.publicKey.toBase58() }),
        });
        const action = (await r.json()) as ActionPostResponse & { message?: string } & Record<string, unknown>;
        if (!r.ok) throw new Error(action.message ?? "Couldn't prepare the transaction");
        toast.update(id, { body: wallet.kind === "burner" ? "Signing with your instant wallet…" : "Approve in your wallet…" }, 0);
        const { signature } = await wallet.signAndSend(action.transaction);
        toast.update(id, { body: "Confirming on Solana…" }, 0);
        const next = action.links?.next;
        if (next && "href" in next) {
          await fetch(next.href, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ account: wallet.publicKey.toBase58(), signature }),
          }).catch(() => {});
        }
        await refresh(o.marketId);
        toast.update(id, { kind: "success", title: o.success, body: action.message, href: explorerTx(signature) });
        // Celebrate the very first trade from this browser.
        try {
          if (/^\/api\/actions\/m\/\d+\?/.test(o.url) && !localStorage.getItem("hunch:first-trade")) {
            localStorage.setItem("hunch:first-trade", signature);
            confetti();
          }
        } catch {}
        return action;
      } catch (e) {
        const msg = (e as Error).message ?? "Something went wrong";
        const rejected = /reject|denied|cancel/i.test(msg);
        toast.update(id, { kind: rejected ? "info" : "error", title: rejected ? "Cancelled" : "Didn't go through", body: rejected ? undefined : msg });
        return null;
      } finally {
        setBusy(false);
      }
    },
    [wallet, toast, refresh],
  );

  return { run, busy };
}
