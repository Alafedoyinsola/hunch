import { PublicKey } from "@solana/web3.js";
import { getPortfolio } from "@/lib/server/chain";

export async function GET(req: Request) {
  const owner = new URL(req.url).searchParams.get("owner");
  let pk: PublicKey;
  try {
    pk = new PublicKey(owner ?? "");
  } catch {
    return Response.json({ error: "Invalid owner" }, { status: 400 });
  }
  try {
    return Response.json(await getPortfolio(pk), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[api] portfolio", e);
    return Response.json({ error: "RPC unavailable" }, { status: 503 });
  }
}
