"use client";

/**
 * Opinions: each comment is a memo signed by its author and tagged with the
 * market, so the thread lives on Solana like the trades do. Comments carry
 * the side the author held when posting ("YES holder"), so you can see who
 * has skin in the game.
 */
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useAction } from "@/lib/client/action";
import { useComments } from "@/lib/client/api";
import { useHunchWallet } from "@/lib/client/wallet";
import { useNow } from "@/lib/client/use-now";
import { explorerTx } from "@/lib/config";
import { ago, shortAddr } from "@/lib/market";
import type { Comment } from "@/lib/server/chain";
/** Must match COMMENT_MAX in lib/tx (kept local so the client bundle skips tx code). */
const COMMENT_MAX = 280;
import { Avatar } from "./wallet";
import { Spinner, cx } from "./ui";

type Filter = "all" | "yes" | "no";

export function Comments({ marketId, open }: { marketId: string; open: boolean }) {
  const { data, isLoading } = useComments(marketId);
  const wallet = useHunchWallet();
  const { run, busy } = useAction();
  const now = useNow(30_000);
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const comments = data ?? [];
  const me = wallet.publicKey?.toBase58();

  const yes = comments.filter((c) => c.side === "yes").length;
  const no = comments.filter((c) => c.side === "no").length;
  const shown = filter === "all" ? comments : comments.filter((c) => c.side === filter);
  const left = COMMENT_MAX - Array.from(text.trim()).length;

  async function post() {
    if (!text.trim() || left < 0) return;
    const r = await run({ url: `/api/comments/${marketId}`, body: { text }, marketId, pending: "Posting your take", success: "Your take is on-chain" });
    if (r) setText("");
  }

  return (
    <section className="mt-12" aria-labelledby="opinions">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-ink pb-3">
        <div>
          <p className="kicker">Opinions</p>
          <h2 id="opinions" className="mt-1 font-serif text-[34px] leading-none">What people think</h2>
        </div>
        {yes + no > 0 ? (
          <div className="min-w-[220px]">
            <div className="num flex justify-between text-[12px] font-semibold">
              <span className="text-yes">{yes} YES holder{yes === 1 ? "" : "s"}</span>
              <span className="text-no">{no} NO holder{no === 1 ? "" : "s"}</span>
            </div>
            <div className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-no-soft">
              <div className="bg-yes transition-[width] duration-500" style={{ width: `${(yes / (yes + no)) * 100}%` }} />
              <div className="flex-1 bg-no" />
            </div>
          </div>
        ) : null}
      </div>

      {open ? (
        <div className="mt-5 rounded-2xl border border-rule bg-card p-4">
          <div className="flex gap-3">
            {me ? <Avatar seed={me} size={34} /> : <span className="size-[34px] shrink-0 rounded-full bg-paper-2" />}
            <div className="min-w-0 flex-1">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void post();
                }}
                rows={2}
                maxLength={COMMENT_MAX + 40}
                placeholder={me ? "Why do you think YES or NO? Make your case…" : "Connect to share your take…"}
                aria-label="Your opinion"
                className="w-full resize-none bg-transparent font-serif text-[19px] leading-snug outline-none placeholder:text-ink-3"
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className={cx("num text-[12px]", left < 0 ? "font-semibold text-no" : left < 30 ? "text-ink-2" : "text-ink-3")}>
                  {left} · signed on-chain, can&apos;t be edited
                </span>
                <button
                  onClick={() => (me ? void post() : wallet.setModalOpen(true))}
                  disabled={busy || (!!me && (!text.trim() || left < 0))}
                  className="inline-flex h-9 items-center gap-2 rounded-full bg-ink px-5 text-[13px] font-semibold text-paper disabled:opacity-40"
                >
                  {busy ? <Spinner className="size-3.5" /> : null}
                  {me ? "Post take" : "Connect"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {comments.length > 0 ? (
        <div className="mt-5 flex gap-1 text-[13px] font-semibold">
          {(
            [
              ["all", `All ${comments.length}`],
              ["yes", `YES side ${yes}`],
              ["no", `NO side ${no}`],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              aria-pressed={filter === k}
              className={cx("rounded-full px-3 py-1 transition-colors", filter === k ? "bg-ink text-paper" : "text-ink-2 hover:text-ink")}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      <ul className="mt-3 divide-y divide-rule">
        {isLoading ? (
          [0, 1].map((i) => (
            <li key={i} className="py-4">
              <div className="skeleton h-12 w-full rounded-lg" />
            </li>
          ))
        ) : shown.length === 0 ? (
          <li className="py-8 text-center text-[15px] text-ink-2">{comments.length ? "No takes from this side yet." : "No takes yet. Be the first to make the case."}</li>
        ) : (
          <AnimatePresence initial={false}>
            {shown.map((c) => (
              <CommentRow key={c.sig} c={c} me={c.author === me} now={now} />
            ))}
          </AnimatePresence>
        )}
      </ul>
    </section>
  );
}

function CommentRow({ c, me, now }: { c: Comment; me: boolean; now: number | null }) {
  return (
    <motion.li layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3 py-4">
      <Avatar seed={c.author} size={34} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <Link href={`/u/${c.author}`} className="num font-semibold text-ink hover:underline">
            {me ? "You" : shortAddr(c.author)}
          </Link>
          {c.side ? (
            <span className={cx("rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em]", c.side === "yes" ? "bg-yes-soft text-yes-deep" : "bg-no-soft text-no-deep")}>
              {c.side} holder
            </span>
          ) : (
            <span className="rounded-full border border-rule px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-3">No position</span>
          )}
          <span className="text-ink-3">{now ? ago(c.ts, now) : ""}</span>
          <a href={explorerTx(c.sig)} target="_blank" rel="noopener noreferrer" className="ml-auto text-ink-3 hover:text-ink" title="View this comment on Solana">
            on-chain ↗
          </a>
        </div>
        <p className="mt-1 whitespace-pre-line break-words font-serif text-[19px] leading-snug">{c.text}</p>
      </div>
    </motion.li>
  );
}
