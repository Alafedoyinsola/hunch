"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useHunchWallet } from "@/lib/client/wallet";
import { usePortfolio } from "@/lib/client/api";
import { useFaucet, useGas } from "@/lib/client/faucet";
import { useToast } from "@/lib/client/toast";
import { explorerAccount } from "@/lib/config";
import { usd } from "@/lib/market";
import { Button, Spinner, cx } from "./ui";
import { KeyBackup } from "./key-backup";
import { TraderName } from "./trader-name";

export function WalletButton() {
  const w = useHunchWallet();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { data } = usePortfolio(w.publicKey);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  if (!w.publicKey) {
    return (
      <>
        <Button size="sm" onClick={() => w.setModalOpen(true)} disabled={w.connecting}>
          {w.connecting ? <Spinner /> : null}
          Connect
        </Button>
        <ConnectModal />
      </>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex h-8 items-center gap-2 rounded-full border border-ink/20 bg-card pl-1 pr-3 text-[13px] font-semibold transition-colors hover:border-ink/50"
        aria-expanded={open}
      >
        <Avatar seed={w.publicKey.toBase58()} />
        <span className="num">{w.funding ? "Funding…" : data ? usd(data.usdc, { decimals: 2 }) : "…"}</span>
        <span className="hidden text-ink-3 sm:inline"><TraderName addr={w.publicKey.toBase58()} link={false} /></span>
      </button>
      <AnimatePresence>{open ? <AccountMenu onClose={() => setOpen(false)} /> : null}</AnimatePresence>
      <ConnectModal />
    </div>
  );
}

export function Avatar({ seed, size = 24 }: { seed: string; size?: number }) {
  // Deterministic two-tone disc from the address.
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const a = h % 360;
  return (
    <span
      className="inline-block shrink-0 rounded-full border border-ink/20"
      style={{ width: size, height: size, background: `conic-gradient(from ${a}deg, oklch(0.62 0.12 ${a}), oklch(0.85 0.06 ${(a + 140) % 360}), oklch(0.62 0.12 ${a}))` }}
      aria-hidden
    />
  );
}

function AccountMenu({ onClose }: { onClose: () => void }) {
  const w = useHunchWallet();
  const toast = useToast();
  const { data, isLoading } = usePortfolio(w.publicKey);
  const { fund, funding } = useFaucet();
  const gas = useGas();
  const addr = w.publicKey!.toBase58();
  const lowSol = !isLoading && !!data && data.sol < 5_000_000;

  return (
    <motion.div
      initial={{ opacity: 0, y: -6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.98 }}
      transition={{ duration: 0.16 }}
      className="absolute right-0 top-10 z-50 max-h-[calc(100dvh-5rem)] w-[min(300px,calc(100vw-1.5rem))] origin-top-right overflow-y-auto overscroll-contain glass-pop rounded-2xl p-4"
    >
      <div className="flex items-center gap-3">
        <Avatar seed={addr} size={36} />
        <div className="min-w-0">
          <p className="kicker">{w.kind === "burner" ? "Instant wallet · devnet" : "Connected wallet"}</p>
          <a href={explorerAccount(addr)} target="_blank" rel="noreferrer" className="num link-underline text-[13px]">
            <TraderName addr={addr} link={false} /> ↗
          </a>
        </div>
        <button
          className="ml-auto text-[12px] text-ink-3 hover:text-ink"
          onClick={() => {
            void navigator.clipboard.writeText(addr);
            toast.push({ kind: "info", title: "Address copied" });
          }}
        >
          Copy
        </button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-paper-2 px-3 py-2">
          <p className="kicker">Test USDC</p>
          <p className="num text-[18px] font-semibold">{isLoading ? "…" : usd(data?.usdc ?? 0, { decimals: 2 })}</p>
        </div>
        <div className={cx("rounded-xl px-3 py-2", lowSol ? "bg-no-soft" : "bg-paper-2")}>
          <p className="kicker">SOL (fees){lowSol ? <span className="ml-1 text-no">· low</span> : null}</p>
          <p className="num text-[18px] font-semibold">{isLoading ? "…" : ((data?.sol ?? 0) / 1e9).toFixed(3)}</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="paper" size="sm" className="w-full" onClick={fund} disabled={funding}>
          {funding ? <Spinner /> : "＋"} 1,000 USDC
        </Button>
        <Button variant={lowSol ? "ink" : "paper"} size="sm" className="w-full" onClick={gas.request} disabled={gas.busy} title="A little devnet SOL to pay transaction fees">
          {gas.busy ? <Spinner /> : "⛽"} SOL for fees
        </Button>
      </div>
      {lowSol ? <p className="mt-1.5 text-[11px] text-no">You need a little SOL to pay fees. Tap &ldquo;SOL for fees&rdquo;.</p> : null}
      {w.kind === "burner" ? <KeyBackup mode={w.keyMode} /> : null}
      <div className="mt-3 flex justify-between border-t border-rule pt-3 text-[13px]">
        <span className="flex gap-4">
          <a href="/portfolio" className="font-semibold hover:underline" onClick={onClose}>
            Portfolio →
          </a>
          {w.publicKey ? (
            <a href={`/u/${w.publicKey.toBase58()}`} className="font-semibold hover:underline" onClick={onClose}>
              Profile →
            </a>
          ) : null}
        </span>
        <button
          className="text-ink-3 hover:text-no"
          onClick={() => {
            w.disconnect();
            onClose();
          }}
        >
          Disconnect
        </button>
      </div>
    </motion.div>
  );
}

const noop = () => () => {};
/** True once running in the browser (portals need document.body). */
const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

/** Phone wallets open a page in their own browser, where they connect like an extension. */
function walletAppLinks(): { name: string; href: string }[] {
  const url = encodeURIComponent(window.location.href);
  const ref = encodeURIComponent(window.location.origin);
  return [
    { name: "Phantom", href: `https://phantom.app/ul/browse/${url}?ref=${ref}` },
    { name: "Solflare", href: `https://solflare.com/ul/v1/browse/${url}?ref=${ref}` },
  ];
}

const isPhone = () => /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /macintosh/i.test(navigator.userAgent));

export function ConnectModal() {
  const w = useHunchWallet();
  const hydrated = useHydrated();
  const open = w.modalOpen && !w.publicKey;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && w.setModalOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, w]);

  // Portal to <body>: the header's backdrop-filter would otherwise make it the
  // containing block for `fixed`, pushing the sheet off the top of a phone screen.
  if (!hydrated) return null;
  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/40 p-4 backdrop-blur-[2px] sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => w.setModalOpen(false)}>
          <motion.div
            role="dialog"
            aria-modal
            aria-label="Connect a wallet"
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className="max-h-[calc(100dvh-2rem)] w-full max-w-[420px] overflow-y-auto overscroll-contain glass-pop rounded-3xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="kicker">Devnet · test money only</p>
            <h2 className="mt-1 font-serif text-[34px] leading-none">Pick a wallet</h2>
            <button
              onClick={async () => {
                await w.connectBurner();
                w.setModalOpen(false);
              }}
              className="group mt-5 flex w-full items-center gap-4 rounded-2xl border-2 border-ink bg-mark/60 p-4 text-left transition-transform hover:-translate-y-0.5"
            >
              <span className="grid size-11 place-items-center rounded-xl bg-ink text-mark">
                <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
                  <path d="M13.5 2 4 13.5h6.5L9 22l10-12h-6.6L13.5 2Z" />
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 font-semibold">
                  Instant wallet <span className="rounded-full bg-ink px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-paper">Fastest</span>
                </span>
                <span className="block text-[13px] text-ink-2">No extension. Funded with 1,000 test USDC. Trades sign in one tap.</span>
              </span>
              <span className="text-ink-3 transition-transform group-hover:translate-x-0.5">→</span>
            </button>
            <p className="kicker mt-6">Or use your own</p>
            <div className="mt-2 flex flex-col gap-2">
              {isPhone() && w.available.every((a) => a.name === "Mobile Wallet Adapter") ? (
                <>
                  {w.available.map((a) => (
                    <button
                      key={a.name}
                      onClick={async () => {
                        await w.connectAdapter(a.name);
                        w.setModalOpen(false);
                      }}
                      className="flex items-center gap-3 rounded-xl border border-ink/15 p-3 text-left font-semibold transition-colors hover:border-ink hover:bg-paper"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={a.icon} alt="" className="size-7 rounded-lg" />
                      Wallet app on this phone
                      <span className="ml-auto text-[12px] font-normal text-ink-3">set to Devnet</span>
                    </button>
                  ))}
                  {walletAppLinks().map((a) => (
                    <a key={a.name} href={a.href} className="flex items-center gap-3 rounded-xl border border-ink/15 p-3 text-left font-semibold transition-colors hover:border-ink hover:bg-paper">
                      Open in {a.name}
                      <span className="ml-auto text-[12px] font-normal text-ink-3">set to Devnet</span>
                    </a>
                  ))}
                  <p className="text-[12px] leading-relaxed text-ink-3">Opens Hunch inside the wallet app, where it connects like on desktop.</p>
                </>
              ) : w.available.length === 0 ? (
                <p className="rounded-xl bg-paper-2 p-3 text-[13px] text-ink-2">No wallet extension found. Phantom, Solflare and Backpack all work; switch them to Devnet first.</p>
              ) : (
                w.available.map((a) => (
                  <button
                    key={a.name}
                    onClick={async () => {
                      await w.connectAdapter(a.name);
                      w.setModalOpen(false);
                    }}
                    className="flex items-center gap-3 rounded-xl border border-ink/15 p-3 text-left font-semibold transition-colors hover:border-ink hover:bg-paper"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.icon} alt="" className="size-7 rounded-lg" />
                    {a.name}
                    <span className="ml-auto text-[12px] font-normal text-ink-3">set to Devnet</span>
                  </button>
                ))
              )}
            </div>
            <p className={cx("mt-5 text-[12px] leading-relaxed text-ink-3")}>Hunch runs on Solana devnet against the live pm-AMM program. Nothing here has real value.</p>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
