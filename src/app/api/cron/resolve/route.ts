import { connection as requestTime } from "next/server";
import { resolveDue, resolverAddress } from "@/lib/server/resolver";

/**
 * Resolve every auto-resolving market that has closed. Safe to call by anyone,
 * any time: outcomes come from the on-chain rule and the closing price, and
 * resolved markets are skipped. Called by Vercel Cron as a backstop; markets
 * also resolve when someone loads them.
 */
export async function GET() {
  await requestTime();
  const resolver = resolverAddress()?.toBase58() ?? null;
  if (!resolver) return Response.json({ resolver, resolved: [], error: "No resolver key configured" }, { status: 503 });
  const resolved = await resolveDue();
  return Response.json({ resolver, resolved }, { headers: { "Cache-Control": "no-store" } });
}
