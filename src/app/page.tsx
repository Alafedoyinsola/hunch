import { Suspense } from "react";
import { io } from "next/cache";
import { FrontPage } from "@/components/front-page";
import { listMarkets } from "@/lib/server/chain";

export default function Home() {
  return (
    <Suspense fallback={<FrontSkeleton />}>
      <Markets />
    </Suspense>
  );
}

async function Markets() {
  await io();
  const markets = await listMarkets().catch(() => []);
  return <FrontPage initial={markets} />;
}

function FrontSkeleton() {
  return (
    <div className="grid gap-8 pt-6 lg:grid-cols-[1.55fr_1fr]" aria-busy>
      <div className="space-y-4">
        <div className="skeleton h-4 w-40" />
        <div className="skeleton h-16 w-full" />
        <div className="skeleton h-16 w-3/4" />
        <div className="skeleton mt-6 h-24 w-56" />
        <div className="skeleton h-2 w-full" />
      </div>
      <div className="space-y-4">
        <div className="skeleton h-28 w-full" />
        <div className="skeleton h-28 w-full" />
        <div className="skeleton h-40 w-full" />
      </div>
    </div>
  );
}
