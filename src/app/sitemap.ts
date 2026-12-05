import type { MetadataRoute } from "next";
import { connection as requestTime } from "next/server";
import { siteUrl } from "@/lib/config";
import { listMarkets } from "@/lib/server/chain";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await requestTime(); // markets live on chain: never prerender
  const base = siteUrl();
  const pages = ["", "/play", "/leaders", "/create", "/how", "/portfolio"].map((p) => ({ url: `${base}${p}` }));
  const markets = await listMarkets().catch(() => []);
  return [...pages, ...markets.map((m) => ({ url: `${base}/m/${m.id}` }))];
}
