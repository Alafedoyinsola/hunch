"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { PublicKey } from "@solana/web3.js";
import type { MarketSummary } from "../market";
import type { Comment, Leader, MarketDetail, Portfolio, Profile, TapeItem } from "../server/chain";

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error ?? `Request failed (${r.status})`);
  return (await r.json()) as T;
}

export function useMarkets(initial?: MarketSummary[]) {
  return useQuery({
    queryKey: ["markets"],
    queryFn: () => getJson<{ markets: MarketSummary[] }>("/api/markets").then((r) => r.markets),
    initialData: initial,
    refetchInterval: 12_000,
  });
}

export function useMarket(id: string, initial?: MarketDetail) {
  return useQuery({
    queryKey: ["market", id],
    queryFn: () => getJson<{ market: MarketDetail }>(`/api/markets/${id}`).then((r) => r.market),
    initialData: initial,
    refetchInterval: 8_000,
  });
}

export function usePortfolio(owner: PublicKey | null) {
  return useQuery({
    queryKey: ["portfolio", owner?.toBase58()],
    queryFn: () => getJson<Portfolio>(`/api/portfolio?owner=${owner!.toBase58()}`),
    enabled: !!owner,
    refetchInterval: 15_000,
  });
}

export function useTape() {
  return useQuery({
    queryKey: ["tape"],
    queryFn: () => getJson<{ tape: TapeItem[] }>("/api/tape").then((r) => r.tape),
    refetchInterval: 12_000,
  });
}

/** Refresh everything that a confirmed transaction may have changed. */
export function useRefreshAfterTx() {
  const qc = useQueryClient();
  return async (marketId?: string) => {
    await fetch(`/api/refresh?id=${marketId ?? "registry"}`, { method: "POST" }).catch(() => {});
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["markets"] }),
      qc.invalidateQueries({ queryKey: ["portfolio"] }),
      qc.invalidateQueries({ queryKey: ["tape"] }),
      qc.invalidateQueries({ queryKey: ["leaders"] }),
      qc.invalidateQueries({ queryKey: ["comments"] }),
      qc.invalidateQueries({ queryKey: ["profile"] }),
      qc.invalidateQueries({ queryKey: ["names"] }),
      marketId ? qc.invalidateQueries({ queryKey: ["market", marketId] }) : Promise.resolve(),
    ]);
  };
}

export function useLeaders() {
  return useQuery({
    queryKey: ["leaders"],
    queryFn: () => getJson<{ leaders: Leader[] }>("/api/leaders").then((r) => r.leaders),
    refetchInterval: 20_000,
  });
}

export function useComments(marketId: string) {
  return useQuery({
    queryKey: ["comments", marketId],
    queryFn: () => getJson<{ comments: Comment[] }>(`/api/comments/${marketId}`).then((r) => r.comments),
    refetchInterval: 10_000,
  });
}

export function useProfile(address: string) {
  return useQuery({
    queryKey: ["profile", address],
    queryFn: () => getJson<{ profile: Profile }>(`/api/profile/${address}`).then((r) => r.profile),
    refetchInterval: 20_000,
  });
}

/** Every username on Hunch, address → name. */
export function useNames() {
  return useQuery({
    queryKey: ["names"],
    queryFn: () => getJson<{ names: Record<string, string> }>("/api/names").then((r) => r.names),
    staleTime: 15_000,
    refetchInterval: 60_000,
  });
}
