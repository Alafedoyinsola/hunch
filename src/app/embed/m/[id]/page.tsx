import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { io } from "next/cache";
import { EmbedCard } from "@/components/embed-card";
import { getMarket } from "@/lib/server/chain";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "Embedded market", robots: { index: false } };

export default function EmbedPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="fixed inset-0 z-[100] bg-paper" />}>
      <Embed params={params} />
    </Suspense>
  );
}

async function Embed({ params }: Props) {
  const { id } = await params;
  await io();
  const m = await getMarket(id).catch(() => null);
  if (!m) notFound();
  return <EmbedCard initial={m} />;
}
