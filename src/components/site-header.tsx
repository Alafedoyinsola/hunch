"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTape } from "@/lib/client/api";
import { useNow } from "@/lib/client/use-now";
import { ago, usd } from "@/lib/market";
import { WalletButton } from "./wallet";
import { ThemeToggle } from "./theme-toggle";
import { cx } from "./ui";
import { TraderName } from "./trader-name";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/#markets", label: "Markets" },
  { href: "/play", label: "Swipe" },
  { href: "/leaders", label: "Leaders" },
  { href: "/create", label: "Create" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/how", label: "How it works" },
];

export function SiteHeader() {
  const path = usePathname();
  if (path.startsWith("/embed")) return null; // iframes get the bare card
  return <HeaderFrame path={path} />;
}

/** Rendered while the route's pathname streams in (no active nav state). */
export function SiteHeaderFallback() {
  return <HeaderFrame path={null} />;
}

/** Home only on "/", Markets on any market page, the rest by prefix. */
function isActive(href: string, path: string): boolean {
  if (href === "/") return path === "/";
  if (href === "/#markets") return path.startsWith("/m/");
  return path.startsWith(href);
}

function HeaderFrame({ path: rawPath }: { path: string | null }) {
  const path = rawPath ?? "";

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-rule bg-paper/80 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-4 px-4 sm:px-6">
          <Link href="/" className="group flex shrink-0 items-center gap-2.5" aria-label="Hunch: home">
            <LogoMark />
            <span className="text-[22px] font-bold leading-none tracking-[-0.04em] text-ink">Hunch</span>
            <span className="hidden rounded-full border border-rule px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-3 sm:inline">Devnet</span>
          </Link>

          <nav className="mx-auto hidden items-center gap-0.5 rounded-full border border-rule bg-card p-1 xl:flex" aria-label="Main">
            {NAV.map((n) => {
              const on = isActive(n.href, path);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={on ? "page" : undefined}
                  className={cx(
                    "whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold transition-colors",
                    on ? "bg-ink text-paper shadow-sm" : "text-ink-2 hover:bg-ink/[0.06] hover:text-ink",
                  )}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-2 xl:ml-0">
            <ThemeToggle />
            <WalletButton />
          </div>
        </div>

        <nav className="mx-auto flex max-w-[1240px] gap-1 overflow-x-auto px-4 pb-2.5 text-[13px] font-semibold [scrollbar-width:none] xl:hidden" aria-label="Main mobile">
          {NAV.map((n) => {
            const on = isActive(n.href, path);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={cx("whitespace-nowrap rounded-full px-3.5 py-1.5 transition-colors", on ? "bg-ink text-paper" : "text-ink-2 hover:text-ink")}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <Ticker />
    </>
  );
}

/** The pm-AMM's Φ curve with the market price as a dot; flips with the theme. */
function LogoMark() {
  return (
    <svg viewBox="0 0 32 32" className="size-8 shrink-0 transition-transform duration-300 group-hover:-rotate-6" aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-ink" />
      <path d="M5 24.5C11 24.5 12.5 23.5 14.5 19.5S18 9 27 8.5" fill="none" strokeWidth="2.6" strokeLinecap="round" className="stroke-paper" />
      <circle cx="17.6" cy="13.2" r="3.4" fill="#F2DC6B" strokeWidth="1.4" className="stroke-ink" />
    </svg>
  );
}

/** The live tape: trades placed through Hunch and its Blinks, straight from chain. */
function Ticker() {
  const { data } = useTape();
  const now = useNow(10_000);
  const items = data ?? [];
  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="flex h-9 items-center gap-3 border-b border-rule text-[12px] text-ink-3">
          <span className="size-1.5 animate-pulse-dot rounded-full bg-no" />
          <span className="kicker whitespace-nowrap text-ink">Live tape</span>
          <span className="truncate">Trades placed through Hunch and its Blinks appear here the moment they land on Solana.</span>
        </div>
      </div>
    );
  }
  const row = (k: string) => items.map((t) => (
    <Link key={k + t.sig} aria-hidden={k === "b" || undefined} tabIndex={k === "b" ? -1 : undefined} href={`/m/${t.marketId}`} className="inline-flex shrink-0 items-center gap-2 px-5 hover:text-ink">
      <span className={cx("num font-semibold", t.side === "yes" ? "text-yes" : "text-no")}>
        {t.kind === "buy" ? "▲" : "▼"} {t.side?.toUpperCase()} {usd(t.usdc)}
      </span>
      <span className="max-w-[280px] truncate font-serif text-[15px] text-ink">{t.question}</span>
      <span className="num text-ink-3">
        <TraderName addr={t.trader} link={false} /> · {now ? ago(t.ts, now) : ""}
      </span>
    </Link>
  ));
  return (
    <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
      <div className="relative flex h-9 items-center overflow-hidden border-b border-rule text-[12px] text-ink-2">
        <span className="z-10 flex h-full items-center gap-2 bg-paper pr-3">
          <span className="size-1.5 animate-pulse-dot rounded-full bg-no" />
          <span className="kicker text-ink">Live</span>
        </span>
        <div className="group flex overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_4%,black_96%,transparent)]">
          <div className="flex animate-marquee group-hover:[animation-play-state:paused]">
            {row("a")}
            {row("b")}
          </div>
        </div>
      </div>
    </div>
  );
}
