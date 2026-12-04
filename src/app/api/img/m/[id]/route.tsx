import { marketCardImage } from "@/lib/og-market";
import type { MarketSummary } from "@/lib/market";
import { getMarket, getMarketView } from "@/lib/server/chain";

type Ctx = { params: Promise<{ id: string }> };

/** Blink icon (?shape=square, 1:1) and link preview (?shape=wide, 1200×630). */
export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  const wide = new URL(req.url).searchParams.get("shape") === "wide";
  const detail = await Promise.race([getMarket(id), new Promise<null>((r) => setTimeout(() => r(null), 4_000))]).catch(() => null);
  const m: Partial<MarketSummary> | null = detail ?? (await getMarketView(id).catch(() => null));
  if (!m || !m.id) return new Response("Not found", { status: 404 });
  return marketCardImage(m, wide, "public, max-age=30, s-maxage=30, stale-while-revalidate=300");
}
