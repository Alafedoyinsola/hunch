import { after } from "next/server";
import { getMarket } from "@/lib/server/chain";
import { resolveDue } from "@/lib/server/resolver";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const market = await getMarket(id);
    if (!market) return Response.json({ error: "Market not found" }, { status: 404 });
    if (market.meta?.auto && !market.resolved && Date.now() / 1000 > market.endTs) {
      after(() => resolveDue().catch((e) => console.error("[resolver]", e)));
    }
    return Response.json({ market }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[api] market", e);
    return Response.json({ error: "RPC unavailable" }, { status: 503 });
  }
}
