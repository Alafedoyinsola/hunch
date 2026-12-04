import Link from "next/link";
import { PROGRAM_ID, REGISTRY, explorerAccount } from "@/lib/config";

export function SiteFooter() {
  return (
    <footer className="mx-auto mt-24 max-w-[1240px] px-4 pb-10 sm:px-6">
      <div className="rule-double" />
      <div className="grid gap-8 pt-6 text-[13px] text-ink-2 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="font-serif text-[30px] leading-none text-ink">Hunch</p>
          <p className="mt-2 max-w-[36ch]">Prediction markets that live where the conversation is. Every market is a Blink; every price comes from the pm-AMM curve.</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="kicker mb-1">Product</p>
          <Link href="/create" className="hover:text-ink">Create a market</Link>
          <Link href="/portfolio" className="hover:text-ink">Portfolio</Link>
          <Link href="/how" className="hover:text-ink">How the pm-AMM works</Link>
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="kicker mb-1">On-chain</p>
          <a href={explorerAccount(PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer" className="hover:text-ink">pm-AMM program ↗</a>
          <a href={explorerAccount(REGISTRY.toBase58())} target="_blank" rel="noreferrer" className="hover:text-ink">Hunch registry ↗</a>
          <a href="/actions.json" className="hover:text-ink">actions.json</a>
        </div>
      </div>
      <p className="mt-10 text-[12px] text-ink-3">Devnet only: test USDC has no value. Markets are resolved by their creators; read the rules before you trade.</p>
    </footer>
  );
}
