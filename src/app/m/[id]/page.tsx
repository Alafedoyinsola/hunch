import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { io } from "next/cache";
import { MarketScreen } from "@/components/market-screen";
import { marketImageUrl } from "@/lib/blink";
import { pct, questionOf } from "@/lib/market";
import { getMarket, getMarketView } from "@/lib/server/chain";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  await io(); // live market data: read at request time
  const m = await getMarketView(id).catch(() => null);
  if (!m) return { title: "Market not found" };
  const q = questionOf(m);
  const description = `${pct(m.price)} chance of YES. Trade it right from the post: this link is a Blink.`;
  return {
    title: q,
    description,
    openGraph: { title: q, description, images: [{ url: marketImageUrl(m, "wide"), width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title: q, description, images: [marketImageUrl(m, "wide")] },
  };
}

export default function MarketPage({ params }: Props) {
  return (
    <Suspense fallback={<MarketSkeleton />}>
      <Market params={params} />
    </Suspense>
  );
}

async function Market({ params }: Props) {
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
