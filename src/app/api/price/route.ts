import { connection as requestTime } from "next/server";
import { AUTO_ASSETS, type AutoAsset } from "@/lib/auto";
import { cached } from "@/lib/server/cache";

/** Live spot price for the create form's auto-resolve hint: Binance, then Coinbase. */
export async function GET(req: Request) {
  await requestTime();
  const asset = new URL(req.url).searchParams.get("asset") as AutoAsset | null;
  if (!asset || !(AUTO_ASSETS as readonly string[]).includes(asset)) return Response.json({ error: "Pick SOL, BTC or ETH." }, { status: 400 });
  try {
    const price = await cached(`spot:${asset}`, 10_000, async () => {
      try {
        const r = await fetch(`https://data-api.binance.vision/api/v3/ticker/price?symbol=${asset}USDT`, { signal: AbortSignal.timeout(5_000), cache: "no-store" });
        const b = (await r.json()) as { price?: string };
        if (r.ok && Number(b.price) > 0) return Number(b.price);
      } catch {
        // fall through
      }
      const r = await fetch(`https://api.exchange.coinbase.com/products/${asset}-USD/ticker`, { signal: AbortSignal.timeout(5_000), cache: "no-store" });
      const b = (await r.json()) as { price?: string };
      if (!r.ok || !(Number(b.price) > 0)) throw new Error("no price");
      return Number(b.price);
    });
    return Response.json({ asset, price }, { headers: { "Cache-Control": "public, max-age=10" } });
  } catch {
    return Response.json({ error: "Price unavailable" }, { status: 502 });
  }
}
