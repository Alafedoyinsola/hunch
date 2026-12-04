import { connection as requestTime } from "next/server";
import { liveTape } from "@/lib/server/chain";

export async function GET() {
  await requestTime(); // live data: never prerender
  try {
    return Response.json({ tape: await liveTape() }, { headers: { "Cache-Control": "public, max-age=5, s-maxage=8" } });
  } catch {
    return Response.json({ tape: [] });
  }
}
