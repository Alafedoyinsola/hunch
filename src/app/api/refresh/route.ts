import { marketPdaFromId, touch, touchRegistry } from "@/lib/server/chain";

/** Called by the app after its own transaction confirms: drop stale cache. */
export async function POST(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (id === "registry") touchRegistry();
  else if (id) {
    const pda = marketPdaFromId(id);
    if (pda) touch(pda.toBase58());
  }
  return new Response(null, { status: 204 });
}
