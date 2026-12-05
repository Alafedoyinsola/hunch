import { PublicKey } from "@solana/web3.js";
import { connection as requestTime } from "next/server";
import { getProfile } from "@/lib/server/chain";

type Ctx = { params: Promise<{ address: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  await requestTime(); // live data: never prerender
  const { address } = await params;
  let owner: PublicKey;
  try {
    owner = new PublicKey(address);
  } catch {
    return Response.json({ error: "Not a Solana address" }, { status: 400 });
  }
  try {
    return Response.json({ profile: await getProfile(owner) }, { headers: { "Cache-Control": "public, max-age=10, s-maxage=15" } });
  } catch (e) {
    console.error("[api] profile", e);
    return Response.json({ error: "RPC unavailable" }, { status: 503 });
  }
}
