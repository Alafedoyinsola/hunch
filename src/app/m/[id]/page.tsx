import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { io } from "next/cache";
import { MarketScreen } from "@/components/market-screen";
import { duelFrom, marketImageUrl } from "@/lib/blink";
import { pct, questionOf } from "@/lib/market";
import { getMarket, getMarketView } from "@/lib/server/chain";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { id } = await params;
  const duel = duelFrom(await searchParams);
  await io(); // live market data: read at request time
  const m = await getMarketView(id).catch(() => null);
  if (!m) return { title: "Market not found" };
  const q = questionOf(m);
  const dare = duel && m.status === "open";
  const image = marketImageUrl(m, "wide") + (dare ? `&duel=${duel.side}&by=${encodeURIComponent(duel.by)}` : "");
  const title = dare ? `${duel.by} bet ${duel.side.toUpperCase()}: ${q}` : q;
  const description = dare
    ? `Think they're wrong? Take ${duel.side === "yes" ? "NO" : "YES"} at ${pct(duel.side === "yes" ? 1 - m.price : m.price)}. One tap, no wallet needed.`
    : `${pct(m.price)} chance of YES. Trade it right from the post: this link is a Blink.`;
  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default function MarketPage({ params }: Props) {
  return (
    <Suspense fallback={<MarketSkeleton />}>
      <Market params={params} />
    </Suspense>
  );
}

async function Market({ params }: Pick<Props, "params">) {
  const { id } = await params;
  await io();
  const m = await getMarket(id).catch(() => null);
  if (!m) notFound();
  return <MarketScreen initial={m} />;
}

function MarketSkeleton() {
  return (
    <div className="grid gap-10 pt-6 lg:grid-cols-[1fr_400px]" aria-busy>
      <div className="space-y-4">
        <div className="skeleton h-4 w-48" />
        <div className="skeleton h-14 w-full" />
        <div className="skeleton h-14 w-2/3" />
        <div className="skeleton mt-8 h-24 w-52" />
        <div className="skeleton h-[260px] w-full" />
      </div>
      <div className="skeleton h-[560px] w-full rounded-3xl" />
    </div>
  );
}
