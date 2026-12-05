"use client";

/**
 * Swipe to call it: open markets as a card deck. Right = YES, left = NO,
 * up = skip. Every swipe is a real pm-AMM trade through the same Action
 * endpoint the Blinks use; trades run in order in the background so the
 * deck never waits on the chain.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useMarkets, usePortfolio } from "@/lib/client/api";
import { useAction } from "@/lib/client/action";
import { useHunchWallet } from "@/lib/client/wallet";
import { siteUrl } from "@/lib/config";
import { cents, questionOf, timeLeft, usd, type MarketSummary } from "@/lib/market";
import { OddsBar, Sparkline, Spinner, cx } from "./ui";

type Side = "yes" | "no";
type CallStatus = "pending" | "done" | "failed";
interface Call {
  m: MarketSummary;
  side: Side;
  stake: number;
  status: CallStatus;
  message?: string;
}

const STAKES = [1, 5, 10, 25];
const THRESHOLD = 110;

function shuffle<T>(xs: T[], seed: number): T[] {
  const a = [...xs];
  let s = seed || 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function PlayScreen() {
  const { data: markets, isLoading } = useMarkets();
  const wallet = useHunchWallet();
  const { data: portfolio } = usePortfolio(wallet.publicKey);
  const { run } = useAction();

  const [seed, setSeed] = useState(1);
  const [index, setIndex] = useState(0);
  const [stake, setStake] = useState(5);
  const [calls, setCalls] = useState<Call[]>([]);
  const [fly, setFly] = useState<{ dir: Side | "skip"; key: number } | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  // Freeze the deck when a round starts so live refetches don't reshuffle it.
  const [deck, setDeck] = useState<MarketSummary[] | null>(null);
  if (markets && !deck) setDeck(shuffle(markets.filter((m) => m.status === "open"), seed));

  // Show live odds on the card in front of you.
  const live = useMemo(() => new Map((markets ?? []).map((m) => [m.id, m])), [markets]);
  const current = deck?.[index] ? (live.get(deck[index].id) ?? deck[index]) : undefined;
  const next = deck?.[index + 1] ? (live.get(deck[index + 1].id) ?? deck[index + 1]) : undefined;
  const finished = !!deck && index >= deck.length;

  const balance = wallet.funding ? null : (portfolio?.usdc ?? null);
  const pendingSpend = calls.filter((c) => c.status === "pending").reduce((s, c) => s + c.stake, 0);
  const lowFunds = balance != null && balance / 1e6 - pendingSpend < stake;

  const commit = useCallback(
    (dir: Side | "skip") => {
      if (!current || fly) return;
      if (dir !== "skip") {
        if (!wallet.publicKey) {
          wallet.setModalOpen(true);
          return;
        }
        if (lowFunds) return;
        const m = current;
        const side = dir;
        const amount = stake;
        const callIndex = calls.length;
        setCalls((cs) => [...cs, { m, side, stake: amount, status: "pending" }]);
        queue.current = queue.current.then(async () => {
          const r = await run({
            url: `/api/actions/m/${m.id}?side=${side}&amount=${amount}`,
            marketId: m.id,
            pending: `${side.toUpperCase()} · $${amount}`,
            success: `Called it: ${side.toUpperCase()}`,
          });
          setCalls((cs) => cs.map((c, i) => (i === callIndex ? { ...c, status: r ? "done" : "failed", message: typeof r?.message === "string" ? r.message : undefined } : c)));
        });
      }
      navigator.vibrate?.(dir === "skip" ? 8 : [14, 30, 22]);
      setFly({ dir, key: Date.now() });
      window.setTimeout(() => {
        setFly(null);
        setIndex((i) => i + 1);
      }, 260);
    },
    [current, fly, wallet, lowFunds, stake, calls.length, run],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowRight") commit("yes");
      else if (e.key === "ArrowLeft") commit("no");
      else if (e.key === "ArrowUp" || e.key === " ") {
        e.preventDefault();
        commit("skip");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commit]);

  function again() {
    const s = seed + 1;
    setSeed(s);
    setIndex(0);
    setCalls([]);
    setDeck(markets ? shuffle(markets.filter((m) => m.status === "open"), s) : null);
  }

  return (
    <div className="mx-auto max-w-[520px] pb-16 pt-8 sm:pt-10">
      <div className="text-center">
        <p className="kicker">Swipe to call it</p>
        <h1 className="mt-2 font-serif text-[44px] leading-[0.95] tracking-[-0.02em] sm:text-[56px]">One swipe, one trade.</h1>
        <p className="mx-auto mt-3 max-w-[400px] text-[15px] text-ink-2">
          Right for <b className="text-yes">YES</b>, left for <b className="text-no">NO</b>, up to skip. Every swipe is a real trade on the pm-AMM.
        </p>
      </div>

      <div className="mt-6 flex items-center justify-center gap-2">
        <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-3">Stake</span>
        <div className="flex gap-1 rounded-full border border-rule bg-card p-1">
          {STAKES.map((s) => (
            <button
              key={s}
              onClick={() => setStake(s)}
              aria-pressed={stake === s}
              className={cx("num rounded-full px-3.5 py-1 text-[13px] font-semibold transition-colors", stake === s ? "bg-ink text-paper" : "text-ink-2 hover:text-ink")}
            >
              ${s}
            </button>
          ))}
        </div>
      </div>

      <div className="relative mx-auto mt-6 h-[400px] w-full max-w-[420px] sm:h-[440px]">
        {isLoading || !deck ? (
          <div className="skeleton absolute inset-0 rounded-[28px]" />
        ) : finished || deck.length === 0 ? (
          <RoundOver calls={calls} onAgain={again} empty={deck.length === 0} />
        ) : (
          <>
            {next ? <SwipeCard key={next.id} m={next} stake={stake} behind /> : null}
            {current ? <SwipeCard key={current.id} m={current} stake={stake} fly={fly?.dir} onCommit={commit} /> : null}
          </>
        )}
      </div>

      {!finished && deck && deck.length > 0 ? (
        <>
          <div className="mt-6 flex items-center justify-center gap-4">
            <RoundButton label="NO" tone="no" onClick={() => commit("no")} disabled={!current || lowFunds}>
              ✕
            </RoundButton>
            <RoundButton label="Skip" tone="skip" onClick={() => commit("skip")} disabled={!current}>
              ↑
            </RoundButton>
            <RoundButton label="YES" tone="yes" onClick={() => commit("yes")} disabled={!current || lowFunds}>
              ✓
            </RoundButton>
          </div>
          <p className="num mt-4 text-center text-[12px] text-ink-3">
            {Math.min(index + 1, deck.length)} / {deck.length}
            {calls.length ? ` · ${calls.length} called · ${usd(calls.reduce((s, c) => s + c.stake, 0) * 1e6)} in play` : ""}
            {wallet.funding ? " · Funding your wallet…" : balance != null ? ` · ${usd(balance)} available` : ""}
          </p>
          {lowFunds ? (
            <p className="mt-2 text-center text-[13px] text-no">
              Not enough test USDC for a ${stake} call. Pick a smaller stake or{" "}
              <Link href="/portfolio" className="underline">
                top up
              </Link>
              .
            </p>
          ) : null}
          {!wallet.publicKey ? (
            <p className="mt-2 text-center text-[13px] text-ink-2">
              <button onClick={() => wallet.setModalOpen(true)} className="font-semibold text-ink underline underline-offset-4">
                Connect
              </button>{" "}
              to play. The instant wallet comes with $1,000 test USDC.
            </p>
          ) : null}
          <p className="mt-3 hidden text-center text-[12px] text-ink-3 sm:block">Keyboard: ← NO · → YES · ↑ skip</p>
        </>
      ) : null}

      {calls.length > 0 && !finished ? <CallLog calls={calls} /> : null}
    </div>
  );
}

function SwipeCard({ m, stake, behind, fly, onCommit }: { m: MarketSummary; stake: number; behind?: boolean; fly?: Side | "skip"; onCommit?: (d: Side | "skip") => void }) {
  const [drag, setDrag] = useState({ x: 0, y: 0, active: false });
  const start = useRef<{ x: number; y: number } | null>(null);

  function down(e: ReactPointerEvent) {
    if (behind) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY };
    setDrag({ x: 0, y: 0, active: true });
  }
  function move(e: ReactPointerEvent) {
    if (!start.current) return;
    setDrag({ x: e.clientX - start.current.x, y: e.clientY - start.current.y, active: true });
  }
  function up() {
    if (!start.current) return;
    start.current = null;
    const { x, y } = drag;
    if (x > THRESHOLD) onCommit?.("yes");
    else if (x < -THRESHOLD) onCommit?.("no");
    else if (y < -THRESHOLD) onCommit?.("skip");
    setDrag({ x: 0, y: 0, active: false });
  }

  let tx = drag.x;
  let ty = drag.y;
  if (fly === "yes") tx = 640;
  if (fly === "no") tx = -640;
  if (fly === "skip") ty = -700;
  const rot = fly === "skip" ? 0 : tx / 18;
  const yesHint = Math.max(0, Math.min(1, tx / THRESHOLD));
  const noHint = Math.max(0, Math.min(1, -tx / THRESHOLD));

  return (
    <div
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      role={behind ? undefined : "group"}
      aria-label={behind ? undefined : `${questionOf(m)}. ${Math.round(m.price * 100)}% yes.`}
      className={cx(
        "glass-pop absolute inset-0 flex touch-none select-none flex-col overflow-hidden rounded-[28px] border border-rule bg-card p-6",
        behind ? "pointer-events-none scale-[0.94] opacity-70" : "cursor-grab active:cursor-grabbing",
        !drag.active && "transition-[transform,opacity] duration-[260ms] [transition-timing-function:var(--ease-out-quart)]",
      )}
      style={behind ? { transform: "translateY(14px) scale(0.94)" } : { transform: `translate(${tx}px, ${ty}px) rotate(${rot}deg)`, opacity: fly ? 0 : 1 }}
    >
      <Stamp side="yes" stake={stake} opacity={yesHint} />
      <Stamp side="no" stake={stake} opacity={noHint} />

      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">
        <span>{m.meta?.category ?? "Market"}</span>
        <span className="num">{timeLeft(m.endTs)}</span>
      </div>
      <h2 className="mt-4 line-clamp-4 font-serif text-[32px] leading-[1.05] tracking-[-0.01em] sm:text-[36px]">{questionOf(m)}</h2>
      <div className="mt-auto">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className={cx("font-serif text-[72px] leading-[0.85] tracking-[-0.03em]", m.price >= 0.5 ? "text-yes" : "text-no")}>{Math.round(m.price * 100)}%</p>
            <p className="mt-1 text-[13px] text-ink-3">chance of yes</p>
          </div>
          <Sparkline points={m.spark} width={140} height={54} />
        </div>
        <OddsBar price={m.price} className="mt-4" height={8} />
        <div className="num mt-3 flex justify-between text-[13px] font-semibold">
          <span className="text-yes">YES {cents(m.price)}</span>
          <span className="text-ink-3">
            {usd(m.volume, { compact: true })} vol · {m.traders} trader{m.traders === 1 ? "" : "s"}
          </span>
          <span className="text-no">NO {cents(1 - m.price)}</span>
        </div>
      </div>
    </div>
  );
}

function Stamp({ side, stake, opacity }: { side: Side; stake: number; opacity: number }) {
  return (
    <span
      aria-hidden
      className={cx(
        "pointer-events-none absolute top-6 z-10 rounded-xl border-[3px] px-3 py-1 text-[22px] font-black uppercase tracking-[0.06em]",
        side === "yes" ? "left-6 -rotate-12 border-yes text-yes" : "right-6 rotate-12 border-no text-no",
      )}
      style={{ opacity }}
    >
      {side} ${stake}
    </span>
  );
}

function RoundButton({ label, tone, onClick, disabled, children }: { label: string; tone: "yes" | "no" | "skip"; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={cx(
        "glass-pop grid place-items-center rounded-full border text-[22px] font-bold transition-[transform,background-color,color] duration-150 hover:-translate-y-0.5 active:scale-95 disabled:pointer-events-none disabled:opacity-40",
        tone === "skip" ? "size-12 border-rule bg-card text-ink-3 hover:text-ink" : "size-16",
        tone === "yes" && "border-yes/40 bg-yes-soft text-yes hover:bg-yes hover:text-on-solid",
        tone === "no" && "border-no/40 bg-no-soft text-no hover:bg-no hover:text-on-solid",
      )}
    >
      {children}
    </button>
  );
}

function CallLog({ calls }: { calls: Call[] }) {
  return (
    <ul className="mx-auto mt-8 max-w-[420px] divide-y divide-rule border-y border-rule">
      {[...calls].reverse().slice(0, 6).map((c, i) => (
        <li key={calls.length - i} className="flex items-center gap-3 py-2.5 text-[13px]">
          <span className={cx("num w-16 shrink-0 font-semibold", c.side === "yes" ? "text-yes" : "text-no")}>
            {c.side.toUpperCase()} ${c.stake}
          </span>
          <Link href={`/m/${c.m.id}`} className="min-w-0 flex-1 truncate font-serif text-[15px] hover:underline">
            {questionOf(c.m)}
          </Link>
          <StatusDot status={c.status} />
        </li>
      ))}
    </ul>
  );
}

function StatusDot({ status }: { status: CallStatus }) {
  if (status === "pending") return <Spinner className="size-3.5 text-ink-3" />;
  if (status === "done") return <span className="text-[12px] font-semibold text-yes">✓ on-chain</span>;
  return <span className="text-[12px] font-semibold text-no">failed</span>;
}

function RoundOver({ calls, onAgain, empty }: { calls: Call[]; onAgain: () => void; empty: boolean }) {
  const done = calls.filter((c) => c.status === "done");
  const pending = calls.some((c) => c.status === "pending");
  const staked = done.reduce((s, c) => s + c.stake, 0);
  const yes = done.filter((c) => c.side === "yes").length;
  const text = done.length
    ? `I just called ${done.length} prediction market${done.length === 1 ? "" : "s"} on Hunch, one swipe each (${yes} YES, ${done.length - yes} NO). Your turn 👇`
    : "Swipe right for YES, left for NO. Every swipe is a real trade on Solana 👇";
  const tweet = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(`${siteUrl()}/play`)}`;

  return (
    <div className="glass-pop absolute inset-0 flex flex-col items-center justify-center rounded-[28px] border border-rule bg-card p-8 text-center">
      {empty ? (
        <>
          <p className="font-serif text-[36px] leading-none">No open markets right now.</p>
          <Link href="/create" className="mt-6 inline-flex h-11 items-center rounded-full bg-ink px-6 text-[14px] font-semibold text-paper">
            Create one
          </Link>
        </>
      ) : (
        <>
          <p className="kicker">Round over</p>
          <p className="mt-3 font-serif text-[64px] leading-none tracking-[-0.02em]">{done.length}</p>
          <p className="mt-1 text-[15px] text-ink-2">market{done.length === 1 ? "" : "s"} called · {usd(staked * 1e6)} in play</p>
          {pending ? (
            <p className="mt-3 inline-flex items-center gap-2 text-[13px] text-ink-3">
              <Spinner className="size-3.5" /> Confirming your last calls…
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <a href={tweet} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-full bg-ink px-6 text-[14px] font-semibold text-paper">
              Share on X
            </a>
            <button onClick={onAgain} className="inline-flex h-11 items-center rounded-full border border-rule bg-card px-6 text-[14px] font-semibold hover:border-ink/40">
              Play again
            </button>
          </div>
          <div className="mt-4 flex gap-4 text-[13px] font-semibold text-ink-2">
            <Link href="/portfolio" className="hover:text-ink">
              Your positions →
            </Link>
            <Link href="/leaders" className="hover:text-ink">
              Leaderboard →
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
