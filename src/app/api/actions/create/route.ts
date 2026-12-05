import { actionError, actionJson, actionOptions, readAccount, type ActionGetResponse, type ActionPostResponse } from "@/lib/actions";
import { MICRO, siteUrl } from "@/lib/config";
import { DURATIONS, durationSecs } from "@/lib/durations";
import { autoQuestion, autoRules, isCrowd, parseAuto, type AutoRule } from "@/lib/auto";
import { validateCreate } from "@/lib/meta";
import { resolverKey } from "@/lib/server/resolver";
import { connection } from "@/lib/server/chain";
import { TxError, buildCreateTx, encodeTx } from "@/lib/tx";

export const OPTIONS = actionOptions;

/** A Blink that creates a market: anyone can spin one up from a post. */
export function GET() {
  const body: ActionGetResponse = {
    type: "action",
    icon: `${siteUrl()}/api/img/create`,
    title: "Turn your take into a market",
    description: "Ask a yes/no question, set the odds, seed the pool. You get a Blink anyone can trade, and 1% of every trade.",
    label: "Create market",
    links: {
      actions: [
        {
          type: "transaction",
          label: "Create market",
          href: "/api/actions/create?question={question}&rules={rules}&duration={duration}&odds={odds}&liquidity={liquidity}&category=Internet",
          parameters: [
            { type: "text", name: "question", label: "Will…?", required: true },
            { type: "textarea", name: "rules", label: "How it resolves (optional)" },
            { type: "select", name: "duration", label: "Trading closes in", required: true, options: DURATIONS.map((d) => ({ label: d.label, value: d.value, selected: d.value === "1w" })) },
            { type: "number", name: "odds", label: "Starting YES odds, %", required: true, min: 1, max: 99 },
            { type: "number", name: "liquidity", label: "Seed liquidity (USDC)", required: true, min: 5, max: 10000 },
          ],
        },
      ],
    },
  };
  return actionJson(body, { cache: "public, max-age=300" });
}

/** Build the create transaction. Also used by the app's create page (JSON body). */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const q = url.searchParams;
  let account;
  let json: Record<string, unknown> = {};
  try {
    const text = await req.text();
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    account = await readAccount(new Request(req.url, { method: "POST", body: JSON.stringify(json) }));
  } catch (e) {
    return actionError((e as Error).message);
  }
  const pick = (k: string) => (json[k] ?? q.get(k) ?? undefined) as string | undefined;
  try {
    // closeAt (unix seconds) pins the exact close; buildCreateTx adds 30s of slack, so subtract it.
    const closeAt = Number(pick("closeAt"));
    const secs = Number.isFinite(closeAt) && closeAt > 0 ? Math.floor(closeAt - Date.now() / 1000 - 30) : durationSecs(pick("duration") ?? null);
    if (!secs) return actionError("Pick when trading closes.");
    if (secs < 570) return actionError("Pick a close time at least 10 minutes from now.");

    // Auto-resolve: a price rule, or a crowd rule (the market settles on its own
    // trader count). Hunch's resolver settles both at close.
    const rawAuto = (json.auto ?? (q.get("asset") ? { asset: q.get("asset"), op: q.get("op"), target: q.get("target") } : undefined)) as
      | { asset?: unknown; op?: unknown; target?: unknown }
      | undefined;
    let auto: AutoRule | undefined;
    if (rawAuto) {
      const parsed = parseAuto(rawAuto);
      if (typeof parsed === "string") return actionError(parsed);
      auto = parsed;
    }
    const resolver = auto ? resolverKey() : null;
    if (auto && !resolver) return actionError("Auto-resolve isn't available right now. Create it with your own rules instead.", 503);
    const closeLabel =
      new Date((Date.now() / 1000 + secs + 30) * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" }) + " UTC";
    const { meta, name } = validateCreate(
      auto
        ? { question: pick("question")?.trim() || autoQuestion(auto, closeLabel), rules: autoRules(auto), category: isCrowd(auto) ? "Internet" : "Crypto", auto }
        : { question: pick("question"), rules: pick("rules"), source: pick("source"), category: pick("category") ?? "Other" },
    );
    const odds = Number(pick("odds") ?? 50);
    const liquidity = Number(pick("liquidity") ?? 50);
    const { tx, marketId } = await buildCreateTx(connection(), account, {
      name,
      meta,
      durationSecs: secs,
      initialPriceBps: Math.round(odds * 100),
      liquidityRaw: Math.round(liquidity * MICRO),
      resolver: resolver ?? undefined,
    });
    const body: ActionPostResponse & { marketId: string } = {
      type: "transaction",
      transaction: encodeTx(tx),
      message: `Creating "${meta.question}" with $${liquidity} of liquidity at ${odds}% YES.${auto ? " It resolves itself at close." : ""}`,
      links: { next: { type: "post", href: `/api/actions/create/done?id=${marketId}` } },
      marketId: String(marketId),
    };
    return actionJson(body);
  } catch (e) {
    if (e instanceof TxError) return actionError(e.message, e.status);
    if (e instanceof Error && !(e instanceof TypeError)) return actionError(e.message);
    console.error("[actions] create failed", e);
    return actionError("Couldn't build the transaction. Try again in a moment.", 500);
  }
}
