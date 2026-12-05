import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection as requestTime } from "next/server";
import { Suspense } from "react";
import { explorerTx, siteUrl } from "@/lib/config";
import { shortAddr, usd } from "@/lib/market";
import { getCalledIt, nameBook, type CalledIt } from "@/lib/server/chain";

type Props = { params: Promise<{ id: string; sig: string }> };

async function load(id: string, sig: string): Promise<{ c: CalledIt; who: string } | null> {
  await requestTime();
  const c = await getCalledIt(id, sig).catch(() => null);
  if (!c) return null;
  const name = (await nameBook().catch(() => null))?.byAddr[c.trader];
  return { c, who: name ? `@${name}` : shortAddr(c.trader) };
}

const cents = (p: number) => Math.min(99, Math.max(1, Math.round(p * 100)));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, sig } = await params;
  const r = await load(id, sig);
  if (!r) return { title: "Call not found" };
  const { c, who } = r;
  const image = `${siteUrl()}/api/img/called?m=${c.marketId}&sig=${c.sig}`;
  const title = `${who} called it: ${c.side.toUpperCase()} at ${cents(c.price)}¢`;
  const description = `Bought ${c.side.toUpperCase()} at a ${cents(c.price)}% chance on "${c.question}". It resolved ${c.resolvedSide.toUpperCase()}. Verified on Solana.`;
  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default function CalledPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="skeleton mx-auto mt-10 aspect-[1200/630] w-full max-w-[900px] rounded-3xl" aria-busy />}>
      <Called params={params} />
    </Suspense>
  );
}

async function Called({ params }: Props) {
  const { id, sig } = await params;
  const r = await load(id, sig);
  if (!r) notFound();
  const { c, who } = r;
  const url = `${siteUrl()}/called/${c.marketId}/${c.sig}`;
  const text = `${who} called it: bought ${c.side.toUpperCase()} at ${cents(c.price)}¢ on "${c.question}", and it happened. Verified on Solana 👇`;
  return (
    <div className="mx-auto max-w-[900px] pb-16 pt-8 sm:pt-10">
      <p className="kicker">Proof of Foresight</p>
      <h1 className="mt-2 font-serif text-[36px] leading-tight sm:text-[46px]">
        {who} called it at {cents(c.price)}¢.
      </h1>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/img/called?m=${c.marketId}&sig=${c.sig}`} alt={`${who} bought ${c.side.toUpperCase()} at ${cents(c.price)}¢ and it resolved ${c.resolvedSide.toUpperCase()}`} width={1200} height={630} className="mt-6 w-full rounded-3xl border border-ink/15" />
      <dl className="mt-6 grid gap-3 text-[14px] sm:grid-cols-3">
        <div className="rounded-2xl bg-paper-2 p-4">
          <dt className="kicker">The call</dt>
          <dd className="mt-1">
            Bought <b>{c.side.toUpperCase()}</b> at {cents(c.price)}¢ on {new Date(c.ts * 1000).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" })}
          </dd>
        </div>
        <div className="rounded-2xl bg-paper-2 p-4">
          <dt className="kicker">The result</dt>
          <dd className="mt-1">
            Resolved <b>{c.resolvedSide.toUpperCase()}</b>: {usd(c.usdc)} became {usd(c.shares)}
          </dd>
        </div>
        <div className="rounded-2xl bg-paper-2 p-4">
          <dt className="kicker">The proof</dt>
          <dd className="mt-1">
            <a href={explorerTx(c.sig)} target="_blank" rel="noopener noreferrer" className="num underline underline-offset-2">
              tx {shortAddr(c.sig)} ↗
            </a>
          </dd>
        </div>
      </dl>
      <p className="mt-4 text-[13px] leading-relaxed text-ink-3">
        This card is rebuilt from the transaction itself: Hunch checks that it&apos;s a buy on this market, that the market has resolved, and that the side won. It can&apos;t be edited or faked.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <a href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-[14px] font-semibold text-paper">
          Share on X
        </a>
        <Link href={`/m/${c.marketId}`} className="inline-flex h-11 items-center rounded-full border border-ink/20 px-5 text-[14px] font-semibold hover:border-ink">
          See the market
        </Link>
        <Link href={`/u/${c.trader}`} className="inline-flex h-11 items-center rounded-full border border-ink/20 px-5 text-[14px] font-semibold hover:border-ink">
          {who}&apos;s record
        </Link>
      </div>
    </div>
  );
}
