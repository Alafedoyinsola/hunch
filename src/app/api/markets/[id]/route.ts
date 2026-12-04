import { getMarket } from "@/lib/server/chain";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const market = await getMarket(id);
    if (!market) return Response.json({ error: "Market not found" }, { status: 404 });
    return Response.json({ market }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[api] market", e);
    return Response.json({ error: "RPC unavailable" }, { status: 503 });
  }
}
