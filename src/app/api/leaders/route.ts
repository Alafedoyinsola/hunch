import { connection as requestTime } from "next/server";
import { leaderboard } from "@/lib/server/chain";

export async function GET() {
  await requestTime(); // live data: never prerender
  try {
    return Response.json({ leaders: await leaderboard() }, { headers: { "Cache-Control": "public, max-age=10, s-maxage=15, stale-while-revalidate=60" } });
  } catch (e) {
    console.error("[api] leaders", e);
    return Response.json({ leaders: [], error: "RPC unavailable" }, { status: 503 });
  }
}
