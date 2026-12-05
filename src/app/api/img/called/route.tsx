import { calledItImage } from "@/lib/og-called";
import { shortAddr } from "@/lib/market";
import { getCalledIt, nameBook } from "@/lib/server/chain";

/** "Called it" card for a winning buy: ?m=<market id>&sig=<buy signature>. Verified from chain. */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const c = await getCalledIt(sp.get("m") ?? "", sp.get("sig") ?? "").catch(() => null);
  if (!c) return new Response("Not a winning call", { status: 404 });
  const name = (await nameBook().catch(() => null))?.byAddr[c.trader];
  return calledItImage(c, name ? `@${name}` : shortAddr(c.trader));
}
