import { connection as requestTime } from "next/server";
import { listMarkets } from "@/lib/server/chain";

export async function GET() {
  await requestTime(); // live data: never prerender
  try {
    const markets = await listMarkets();
    return Response.json({ markets }, { headers: { "Cache-Control": "public, max-age=5, s-maxage=8, stale-while-revalidate=30" } });
  } catch (e) {
    console.error("[api] markets", e);
    return Response.json({ markets: [], error: "RPC unavailable" }, { status: 503 });
  }
}
