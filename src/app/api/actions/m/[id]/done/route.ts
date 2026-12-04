import { actionError, actionJson, actionOptions, type CompletedAction } from "@/lib/actions";
import { marketImageUrl } from "@/lib/blink";
import { shares, usd } from "@/lib/market";
import { getMarketView, touch } from "@/lib/server/chain";

type Ctx = { params: Promise<{ id: string }> };

export const OPTIONS = actionOptions;

/** Action chaining: called by the Blink client after the transaction confirms. */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const url = new URL(req.url);
  const m = await getMarketView(id).catch(() => null);
  if (!m) return actionError("Market not found", 404);
  touch(m.pda);
  const kind = url.searchParams.get("kind");
  const side = (url.searchParams.get("side") ?? "").toUpperCase();
  const usdc = Number(url.searchParams.get("usdc") ?? 0);
  const n = Number(url.searchParams.get("shares") ?? 0);

  let title = "Done";
  let description = "Your transaction landed.";
  if (kind === "buy") {
    title = `You called ${side}.`;
    description = `${shares(n)} ${side} shares for ${usd(usdc)}. They pay ${usd(n)} if the market resolves ${side}. Share this Blink to move the odds.`;
  } else if (kind === "sell") {
    title = "Cashed out.";
    description = `Sold ${shares(n)} ${side} for about ${usd(usdc)}.`;
  } else if (kind === "claim") {
    title = "Winnings claimed.";
    description = `${usd(usdc)} is back in your wallet. Called it.`;
  }
  const body: CompletedAction = { type: "completed", icon: marketImageUrl(m), title, description, label: "Done" };
  return actionJson(body);
}
