/**
 * The market Blink: one Action per market, whose shape follows the market's
 * lifecycle: trade while open, wait while awaiting resolution, claim once
 * resolved. The same JSON powers the in-app Blink preview.
 */
import type { ActionGetResponse, LinkedAction } from "./actions";
import { siteUrl } from "./config";
import { cents, questionOf, timeLeft, usd, type MarketView } from "./market";

export const QUICK_AMOUNTS = [5, 25] as const;

export function marketImageUrl(m: Pick<MarketView, "id" | "price" | "status">, shape: "square" | "wide" = "square"): string {
  // Cache-bust on price (1¢ buckets) and status so cards re-render as odds move.
  const v = `${Math.round(m.price * 100)}${m.status[0]}`;
  return `${siteUrl()}/api/img/m/${m.id}?shape=${shape}&v=${v}`;
}

export function marketBlink(m: MarketView & { volume?: number }): ActionGetResponse {
  const base = `/api/actions/m/${m.id}`;
  const q = questionOf(m);
  const yes = cents(m.price);
  const no = cents(1 - m.price);
  const icon = marketImageUrl(m);
  const rules = m.meta?.rules ? `\n\nResolves: ${m.meta.rules}` : "";
  const traded = m.volume ? ` · ${usd(m.volume, { compact: true })} traded` : "";

  if (m.status === "resolved") {
    const won = m.winningSide === 1 ? "YES" : "NO";
    return {
      type: "action",
      icon,
      title: `Resolved ${won} · ${q}`,
      description: `This market resolved ${won}. Holders of ${won} shares can claim $1.00 per share.${rules}`,
      label: "Claim",
      links: { actions: [{ type: "transaction", label: `Claim ${won} winnings`, href: `${base}/claim` }] },
    };
  }

  if (m.status === "awaiting") {
    return {
      type: "action",
      icon,
      title: q,
      description: `Trading closed at YES ${yes}. Waiting for the creator to resolve.${rules}`,
      label: "Awaiting resolution",
      disabled: true,
      links: { actions: [{ type: "transaction", label: "Awaiting resolution", href: `${base}/claim` }] },
    };
  }

  const quick: LinkedAction[] = [];
  for (const side of ["yes", "no"] as const) {
    for (const amt of QUICK_AMOUNTS) {
      quick.push({ type: "transaction", label: `${side.toUpperCase()} · $${amt}`, href: `${base}?side=${side}&amount=${amt}` });
    }
  }
  return {
    type: "action",
    icon,
    title: q,
    description: `YES ${yes} · NO ${no}${traded} · ${timeLeft(m.endTs)}. Each share pays $1 if you're right.${rules}`,
    label: "Trade",
    links: {
      actions: [
        ...quick,
        {
          type: "transaction",
          label: "Place your hunch",
          href: `${base}?side={side}&amount={amount}`,
          parameters: [
            {
              type: "radio",
              name: "side",
              label: "Your call",
              required: true,
              options: [
                { label: `YES · ${yes}`, value: "yes", selected: m.price <= 0.5 },
                { label: `NO · ${no}`, value: "no", selected: m.price > 0.5 },
              ],
            },
            { type: "number", name: "amount", label: "Amount (USDC)", required: true, min: 1, max: 5000 },
          ],
        },
      ],
    },
  };
}

/** A dare from ?duel=yes|no&by=AbCd…WxYz, validated so links can't inject text. */
export function duelFrom(params: URLSearchParams | Record<string, string | string[] | undefined>): { side: "yes" | "no"; by: string } | null {
  const get = (k: string) => (params instanceof URLSearchParams ? params.get(k) : [params[k]].flat()[0]) ?? null;
  const side = get("duel");
  if (side !== "yes" && side !== "no") return null;
  const by = get("by");
  return { side, by: by && /^[1-9A-HJ-NP-Za-km-z]{2,8}…[1-9A-HJ-NP-Za-km-z]{2,8}$/.test(by) ? by : "A friend" };
}
