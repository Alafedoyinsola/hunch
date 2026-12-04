"use client";

import Link from "next/link";
import { useAction } from "@/lib/client/action";
import { usePortfolio } from "@/lib/client/api";
import { useFaucet } from "@/lib/client/faucet";
import { useHunchWallet } from "@/lib/client/wallet";
import { explorerAccount } from "@/lib/config";
import { cents, questionOf, shares, shortAddr, usd } from "@/lib/market";
import type { Position } from "@/lib/server/chain";
import { Button, Countdown, StatusPill, Tween, cx } from "./ui";

export function PortfolioScreen() {
  const wallet = useHunchWallet();
  const { data, isLoading: loadingPortfolio } = usePortfolio(wallet.publicKey);
  // A new instant wallet shows loading until its faucet transfer confirms, never a false $0.
  const isLoading = loadingPortfolio || wallet.funding;
  const { fund, funding } = useFaucet();

  if (!wallet.publicKey) return <SignedOut onConnect={() => wallet.setModalOpen(true)} />;

  const positions = data?.positions ?? [];
  const open = positions.filter((p) => p.market.status !== "resolved" || p.claimable);
  const settled = positions.filter((p) => p.market.status === "resolved" && !p.claimable);
  const cash = data?.usdc ?? 0;
  const held = open.reduce((s, p) => s + p.value, 0);
  const claimable = positions.filter((p) => p.claimable).reduce((s, p) => s + p.value, 0);
  const addr = wallet.publicKey.toBase58();

  return (
    <div className="pt-6 pb-10">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-ink pb-6">
        <div>
          <p className="kicker">Portfolio · {wallet.kind === "burner" ? "Instant wallet" : "Connected wallet"}</p>
          <h1 className="mt-3 font-serif text-[52px] leading-[0.95] tracking-[-0.02em] sm:text-[68px]">Your desk</h1>
          <a href={explorerAccount(addr)} target="_blank" rel="noreferrer" className="num link-underline mt-2 inline-block text-[13px] text-ink-3">
            {shortAddr(addr)} ↗
          </a>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={fund} disabled={funding}>
            {funding ? "Requesting…" : "Get test USDC"}
          </Button>
          <Link href="/create" className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-[14px] font-semibold text-paper">
            Create a market
          </Link>
        </div>
      </header>

      <section className="grid grid-cols-2 border-b border-rule sm:grid-cols-4" aria-label="Summary">
        <Stat k="Net worth" v={cash + held} big loading={isLoading} />
        <Stat k="Cash · test USDC" v={cash} loading={isLoading} />
        <Stat k="In positions" v={held} loading={isLoading} />
        <Stat k="Ready to claim" v={claimable} loading={isLoading} highlight={claimable > 0} />
      </section>

      <section className="pt-10">
        <SectionHead title="Positions" count={open.length} note="Marked to the pm-AMM price. Winning shares pay $1.00." />
        {isLoading ? (
          <Rows />
        ) : open.length ? (
          <div className="mt-4 divide-y divide-rule border-y border-rule">
            {open.map((p) => (
              <PositionRow key={p.market.id + p.side} p={p} />
            ))}
          </div>
        ) : (
          <Empty title="No open positions" body="Find a market you disagree with and take the other side.">
            <Link href="/" className="link-underline text-[14px] font-semibold">
              Browse the front page →
            </Link>
          </Empty>
        )}
      </section>

      <section className="pt-12">
        <SectionHead title="Your markets" count={data?.created.length ?? 0} note="You earn 1% of every trade and resolve each one by its rules." />
        {isLoading ? (
          <Rows />
        ) : data?.created.length ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.created.map((m) => (
              <Link key={m.id} href={`/m/${m.id}`} className={cx("group flex flex-col rounded-2xl border bg-card p-4 transition-colors hover:border-ink", m.status === "awaiting" ? "border-mark ring-2 ring-mark" : "border-ink/15")}>
                <div className="flex items-center justify-between gap-2">
                  <StatusPill status={m.status} winningSide={m.winningSide} />
                  {m.status === "open" ? <Countdown endTs={m.endTs} className="text-[11px] text-ink-3" /> : null}
                </div>
                <p className="mt-3 line-clamp-2 font-serif text-[21px] leading-[1.1] group-hover:underline">{questionOf(m)}</p>
                <div className="mt-auto flex items-end justify-between pt-4">
                  <span className={cx("font-serif text-[36px] leading-none", m.price >= 0.5 ? "text-yes" : "text-no")}>{Math.round(m.price * 100)}%</span>
                  <span className="num text-right text-[11px] leading-relaxed text-ink-3">
                    {usd(m.volume, { compact: true })} vol
                    <br />
                    ≈ {usd(m.volume * 0.01, { decimals: 2 })} earned
                  </span>
                </div>
                {m.status === "awaiting" ? <span className="mt-3 rounded-full bg-ink py-2 text-center text-[13px] font-semibold text-paper">Resolve now →</span> : null}
              </Link>
            ))}
          </div>
        ) : (
          <Empty title="You haven't asked anything yet" body="Every take is a market. Yours could be on the front page in 30 seconds.">
            <Link href="/create" className="link-underline text-[14px] font-semibold">
              Create one →
            </Link>
          </Empty>
        )}
      </section>

      {settled.length ? (
        <section className="pt-12">
          <SectionHead title="Settled" count={settled.length} note="Resolved against you. It happens." />
          <div className="mt-4 divide-y divide-rule border-y border-rule opacity-70">
            {settled.map((p) => (
              <PositionRow key={p.market.id + p.side} p={p} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function PositionRow({ p }: { p: Position }) {
  const { run, busy } = useAction();
  const m = p.market;
  const price = p.side === "yes" ? m.price : 1 - m.price;
  const resolved = m.status === "resolved";
  const won = resolved && p.claimable;
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-3 py-4 md:grid-cols-[minmax(0,1fr)_90px_110px_110px_150px]">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider", p.side === "yes" ? "bg-yes-soft text-yes-deep" : "bg-no-soft text-no-deep")}>{p.side}</span>
          <StatusPill status={m.status} winningSide={m.winningSide} />
        </div>
        <Link href={`/m/${m.id}`} className="mt-1.5 block truncate font-serif text-[20px] leading-tight hover:underline">
          {questionOf(m)}
        </Link>
      </div>
      <Cell k="Shares" v={shares(p.shares)} className="hidden md:block" />
      <Cell k={resolved ? "Result" : "Price"} v={resolved ? (won ? "Won" : "Lost") : cents(price)} className="hidden md:block" />
      <Cell k={won ? "Payout" : "Value"} v={usd(p.value, { decimals: 2 })} strong />
      <div className="col-span-2 flex justify-end md:col-span-1">
        {p.claimable ? (
          <Button size="sm" variant="yes" disabled={busy} onClick={() => run({ url: `/api/actions/m/${m.id}/claim`, marketId: m.id, pending: "Claiming winnings", success: `+${usd(p.value, { decimals: 2 })} claimed` })}>
            Claim {usd(p.value, { decimals: 2 })}
          </Button>
        ) : m.status === "open" ? (
          <div className="flex gap-1.5">
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => run({ url: `/api/actions/m/${m.id}?mode=sell&side=${p.side}&shares=all`, marketId: m.id, pending: `Selling ${p.side.toUpperCase()}`, success: "Cashed out." })}
            >
              Cash out
            </Button>
            <Link href={`/m/${m.id}?side=${p.side}`} className="inline-flex h-8 items-center rounded-full bg-ink px-3.5 text-[13px] font-semibold text-paper">
              Trade
            </Link>
          </div>
        ) : (
          <span className="text-[12px] text-ink-3">{m.status === "awaiting" ? "Awaiting result" : "Settled"}</span>
        )}
      </div>
    </div>
  );
}

function Stat({ k, v, big, loading, highlight }: { k: string; v: number; big?: boolean; loading?: boolean; highlight?: boolean }) {
  return (
    <div className={cx("border-rule py-5 pr-4 [&:not(:first-child)]:sm:border-l [&:not(:first-child)]:sm:pl-6", highlight && "bg-mark/30")}>
      <p className="kicker">{k}</p>
      {loading ? (
        <div className="skeleton mt-2 h-10 w-28" />
      ) : (
        <p className={cx("num mt-1 font-semibold tracking-tight", big ? "text-[36px]" : "text-[28px]")}>
          <Tween value={v / 1e6} format={(x) => usd(x * 1e6, { decimals: 2 })} />
        </p>
      )}
    </div>
  );
}

function Cell({ k, v, strong, className }: { k: string; v: string; strong?: boolean; className?: string }) {
  return (
    <div className={cx("text-right", className)}>
      <p className="text-[11px] text-ink-3">{k}</p>
      <p className={cx("num text-[15px]", strong ? "font-semibold" : "text-ink-2")}>{v}</p>
    </div>
  );
}

function SectionHead({ title, count, note }: { title: string; count: number; note: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="font-serif text-[32px] leading-none">
        {title} <span className="num align-middle text-[14px] text-ink-3">{count}</span>
      </h2>
      <p className="text-[13px] text-ink-3">{note}</p>
    </div>
  );
}

function Empty({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <div className="mt-4 rounded-2xl border border-dashed border-ink/25 px-6 py-10 text-center">
      <p className="font-serif text-[24px]">{title}</p>
      <p className="mt-1 text-[14px] text-ink-3">{body}</p>
      <div className="mt-4">{children}</div>
    </div>
  );
}

function Rows() {
  return (
    <div className="mt-4 space-y-3" aria-busy>
      {[0, 1, 2].map((i) => (
        <div key={i} className="skeleton h-16 w-full" />
      ))}
    </div>
  );
}

function SignedOut({ onConnect }: { onConnect: () => void }) {
  return (
    <section className="mx-auto max-w-[640px] py-20 text-center">
      <p className="kicker">Portfolio</p>
      <h1 className="mt-3 font-serif text-[52px] leading-[0.95] tracking-[-0.02em]">Your desk is empty.</h1>
      <p className="mx-auto mt-4 max-w-[46ch] text-[16px] leading-relaxed text-ink-2">Connect a Solana wallet, or start with an instant wallet: we create one in your browser and fund it with test USDC. No extension, no popups.</p>
      <Button size="lg" className="mt-6" onClick={onConnect}>
        Get started
      </Button>
    </section>
  );
}
