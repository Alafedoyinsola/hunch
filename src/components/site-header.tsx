"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTape } from "@/lib/client/api";
import { useNow } from "@/lib/client/use-now";
import { ago, shortAddr, usd } from "@/lib/market";
import { WalletButton } from "./wallet";
import { ThemeToggle } from "./theme-toggle";
import { cx } from "./ui";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/#markets", label: "Markets" },
  { href: "/create", label: "Create" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/how", label: "How it works" },
];

export function SiteHeader() {
  return <HeaderFrame path={usePathname()} />;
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
  const now = useNow(60_000);
  const date = now ? new Date(now * 1000).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }) : "";
  const isHome = path === "/";

  return (
    <header className="relative z-40">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="flex h-9 items-center justify-between text-[11px] uppercase tracking-[0.14em] text-ink-3">
          <span className="num hidden sm:inline">{date || " "}</span>
          <span className="sm:hidden">Devnet edition</span>
          <span className="hidden sm:inline">Devnet edition · Powered by the pm-AMM</span>
        </div>
        <div className="rule-double" />
        {/* Phones: logo left, controls right. md+: nav · centered masthead · controls. */}
        <div className={cx("grid grid-cols-[auto_1fr] items-center gap-3 md:grid-cols-[1fr_auto_1fr]", isHome ? "py-4 sm:py-6" : "py-3")}>
          <nav className="hidden items-center gap-4 text-[13px] font-medium md:flex lg:gap-5" aria-label="Main">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={isActive(n.href, path) ? "page" : undefined} className={cx("link-underline whitespace-nowrap", isActive(n.href, path) ? "text-ink" : "text-ink-2 hover:text-ink")}>
                {n.label}
              </Link>
            ))}
          </nav>
          <Link href="/" className="group text-left md:text-center" aria-label="Hunch: front page">
            <span className={cx("block font-serif leading-[0.85] tracking-[-0.02em] transition-[font-size] duration-300", isHome ? "text-[56px] sm:text-[84px]" : "text-[40px] sm:text-[48px]")}>
              Hunch
            </span>
            {isHome ? <span className="mt-1 block font-serif text-[15px] italic text-ink-2 sm:text-[17px]">Every take is a market.</span> : null}
          </Link>
          <div className="flex items-center justify-end gap-2">
            <ThemeToggle />
            <WalletButton />
          </div>
        </div>
        <nav className="-mx-1 flex gap-1 overflow-x-auto pb-2 text-[13px] font-medium md:hidden" aria-label="Main mobile">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={isActive(n.href, path) ? "page" : undefined} className={cx("whitespace-nowrap rounded-full px-3 py-1", isActive(n.href, path) ? "bg-ink text-paper" : "text-ink-2")}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-ink" />
      </div>
      <Ticker />
    </header>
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
        {shortAddr(t.trader)} · {now ? ago(t.ts, now) : ""}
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
