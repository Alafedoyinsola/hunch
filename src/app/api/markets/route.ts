import { after, connection as requestTime } from "next/server";
import { resolveDue } from "@/lib/server/resolver";
import { listMarkets } from "@/lib/server/chain";

export async function GET() {
  await requestTime(); // live data: never prerender
  try {
    const markets = await listMarkets();
    // Settle any auto-resolving market that has closed, after the response goes out.
    after(() => resolveDue().catch((e) => console.error("[resolver]", e)));
    return Response.json({ markets }, { headers: { "Cache-Control": "public, max-age=5, s-maxage=8, stale-while-revalidate=30" } });
  } catch (e) {
    console.error("[api] markets", e);
    return Response.json({ markets: [], error: "RPC unavailable" }, { status: 503 });
  }
}
