"use client";

/**
 * Create a market. What you see is what ships: the curve is the pm-AMM your
 * deposit will seed, the card is the front-page card, and the Blink is built
 * by the same function the Action endpoint uses, carrying the same image.
 */
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { marketBlink } from "@/lib/blink";
import { useAction } from "@/lib/client/action";
import { usePortfolio } from "@/lib/client/api";
import { useFaucet } from "@/lib/client/faucet";
import { useNow } from "@/lib/client/use-now";
import { useHunchWallet } from "@/lib/client/wallet";
import { DURATIONS, durationSecs } from "@/lib/durations";
import { type MarketSummary } from "@/lib/market";
import { AUTO_ASSETS, CROWD_MAX, CROWD_MIN, autoExplain, autoProblem, autoQuestion, autoRules, type AutoAsset, type AutoOp, type AutoRule } from "@/lib/auto";
import { CATEGORIES, LIMITS, bytesLeft, type Category } from "@/lib/meta";
import { costToMove, lEffective, lZeroForDeposit, reservesFromPrice, type CurveState } from "@/lib/pm-math";
import { BlinkPreview } from "./blink-preview";
import { MarketCard } from "./market-card";
import { PhiCurve } from "./phi-curve";
import { Button, Spinner, cx } from "./ui";

const LIQUIDITY = [10, 25, 50, 100, 250];
const EXAMPLES: { q: string; c: Category; r: string }[] = [
  { q: "Will SOL close above $300 on Dec 31?", c: "Crypto", r: "YES if the CoinGecko SOL/USD daily close for Dec 31 (UTC) is above $300." },
  { q: "Will it snow in London on Christmas Day?", c: "Science", r: "YES if the Met Office reports snow falling anywhere in London on Dec 25." },
  { q: "Will this post get 1,000 likes by Friday?", c: "Internet", r: "YES if the linked post shows 1,000+ likes at close." },
  { q: "Will the next iPhone drop the Lightning port entirely?", c: "Tech", r: "YES if Apple's next flagship announcement includes no Lightning models." },
];

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function CreateForm({ initialQuestion = "" }: { initialQuestion?: string }) {
  const router = useRouter();
  const wallet = useHunchWallet();
  const { data: portfolio } = usePortfolio(wallet.publicKey);
  const { fund, funding } = useFaucet();
  const { run, busy } = useAction();
  const now = useNow(30_000);

  const [question, setQuestion] = useState(initialQuestion);
  const [rules, setRules] = useState("");
  const [source, setSource] = useState("");
  const [category, setCategory] = useState<Category>("Crypto");
  const [duration, setDuration] = useState<string>("1w");
  const [closeAt, setCloseAt] = useState<number | null>(null);
  const custom = duration === "custom";
  const [odds, setOdds] = useState(50);
  const [liquidity, setLiquidity] = useState(25);
  const [customLiq, setCustomLiq] = useState(false);
  const [tab, setTab] = useState<"blink" | "card">("blink");
  const [touched, setTouched] = useState(false);
  // Auto-resolve: a price rule, or a crowd rule (the market settles on its own
  // trader count). Hunch's resolver settles both at close.
  const [mode, setMode] = useState<"rules" | "auto" | "crowd">("rules");
  const [crowdTarget, setCrowdTarget] = useState("10");
  const [asset, setAsset] = useState<AutoAsset>("SOL");
  const [op, setOp] = useState<AutoOp>(">=");
  const [target, setTarget] = useState("");
  const spot = useSpot(mode === "auto" ? asset : null);

  const secs = custom && closeAt && now ? Math.max(600, Math.floor(closeAt - now)) : (durationSecs(duration) ?? 7 * 86400);
  const p = odds / 100;
  const isAuto = mode !== "rules";
  const rule: AutoRule = useMemo(
    () => (mode === "crowd" ? { asset: "TRADERS", op: ">=", target: Number(crowdTarget) } : { asset, op, target: Number(target) }),
    [mode, crowdTarget, asset, op, target],
  );
  const ruleProblem = isAuto ? autoProblem(rule) : null;
  const closeTs = now ? (custom && closeAt ? closeAt : now + secs) : 0;
  const closeLabel = closeTs ? new Date(closeTs * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" }) + " UTC" : "";
  const q = isAuto ? (ruleProblem ? "" : autoQuestion(rule, closeLabel)) : question.trim().replace(/\s+/g, " ");
  const rulesText = isAuto ? (ruleProblem ? "" : autoRules(rule)) : rules.trim();
  const sourceText = isAuto ? "" : source.trim();
  const cat: Category = mode === "crowd" ? "Internet" : isAuto ? "Crypto" : category;

  // The pool your deposit will create, exactly as the program seeds it.
  const state: CurveState | null = useMemo(() => {
    if (!now || !(liquidity >= 1)) return null;
    const t0 = Math.floor(now);
    const lZero = lZeroForDeposit(liquidity * 1e6, p, secs);
    const { x, y } = reservesFromPrice(p, lEffective(lZero, secs));
    return { reserveYes: x, reserveNo: y, lZero, endTs: t0 + secs, lastAccrualTs: t0, hasLiquidity: true, resolved: false };
  }, [now, liquidity, p, secs]);
  const swing = state ? costToMove(state, Math.min(0.99, p + 0.1), state.lastAccrualTs) / 1e6 : 0;

  const left = bytesLeft({ question: q, rules: rulesText, source: sourceText, category: cat });
  const errors = {
    question: isAuto ? null : q.length < 8 ? "Ask a question of at least 8 characters." : q.length > LIMITS.question ? `Keep it under ${LIMITS.question} characters.` : null,
    auto: ruleProblem,
    source: !isAuto && source && !/^https?:\/\/\S+\.\S+/.test(source.trim()) ? "Use a full http(s) link." : null,
    bytes: left < 0 ? `${-left} bytes over the on-chain budget. Trim the rules or the link.` : null,
    liquidity: !(liquidity >= 5) ? "Seed at least $5." : liquidity > 10_000 ? "Max $10,000 on devnet." : null,
    close: !custom
      ? null
      : !closeAt
        ? "Pick a date and time."
        : now && closeAt - now < 600
          ? "Pick a time at least 10 minutes from now."
          : now && closeAt - now > 365 * 86400
            ? "Pick a time within a year."
            : null,
  };
  const invalid = Object.values(errors).some(Boolean);

  // A draft market, rendered by the same code the live market uses.
  const draft: MarketSummary = useMemo(() => {
    const t0 = Math.floor(now || 0);
    return {
      id: "draft",
      pda: "",
      authority: wallet.publicKey?.toBase58() ?? "",
      yesMint: "",
      noMint: "",
      name: q || "Your question goes here?",
      meta: { question: q || "Your question goes here?", rules: rulesText, source: sourceText || undefined, category: cat, auto: isAuto && !ruleProblem ? rule : undefined },
      startTs: t0,
      endTs: t0 + secs,
      lastAccrualTs: t0,
      reserveYes: state?.reserveYes ?? 0,
      reserveNo: state?.reserveNo ?? 0,
      lZero: state?.lZero ?? 0,
      totalLpShares: 1,
      resolved: false,
      winningSide: 0,
      initialPriceBps: odds * 100,
      vaultBalance: liquidity * 1e6,
      price: p,
      status: "open",
      volume: 0,
      trades: 0,
      traders: 0,
      price24h: p,
      spark: [p, p],
    };
  }, [now, wallet.publicKey, q, rulesText, sourceText, cat, isAuto, ruleProblem, rule, secs, state, odds, liquidity, p]);

  const img = useDebounced(`/api/img/preview?${new URLSearchParams({ q: draft.meta!.question, c: cat, p: String(odds), d: String(secs) })}`, 450);
  // Built after mount: the Blink copy reads the clock (time left).
  const blink = useMemo(() => (now ? { ...marketBlink(draft), icon: img } : undefined), [now, draft, img]);

  const usdc = (portfolio?.usdc ?? 0) / 1e6;
  const short = !!wallet.publicKey && !!portfolio && usdc < liquidity;
  const closes = now ? new Date((custom && closeAt ? closeAt : now + secs) * 1000).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }) : "";

  async function publish() {
    setTouched(true);
    if (invalid) return;
    if (!wallet.publicKey) return wallet.setModalOpen(true);
    if (short) return fund();
    const res = await run({
      url: "/api/actions/create",
      body: isAuto
        ? { auto: rule, duration: custom ? String(secs) : duration, closeAt: custom ? closeAt : undefined, odds, liquidity }
        : { question: q, rules, source, category, duration: custom ? String(secs) : duration, closeAt: custom ? closeAt : undefined, odds, liquidity },
      pending: "Publishing your market",
      success: "Hot off the press.",
    });
    const id = res?.marketId;
    if (typeof id === "string") router.push(`/m/${id}?fresh=1`);
  }

  return (
    <div className="pt-6 pb-10">
      <header className="max-w-[760px]">
        <p className="kicker">Create · New market</p>
        <h1 className="mt-3 text-balance font-serif text-[48px] leading-[0.95] tracking-[-0.02em] sm:text-[68px]">
          Got a hunch? <span className="italic">Put a price on it.</span>
        </h1>
        <p className="mt-4 max-w-[58ch] text-[16px] leading-relaxed text-ink-2">
          Your question becomes a pm-AMM market on Solana and a Blink you can post anywhere. You seed the pool, earn half of every 2% trading fee, and call the result when it closes.
        </p>
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1.12fr_1fr] lg:gap-14">
        <form
          className="min-w-0 space-y-10"
          onSubmit={(e) => {
            e.preventDefault();
            void publish();
          }}
        >
          <Section n="01" title="The question" hint="Yes or no, with a clear deadline. This is the headline.">
            {isAuto ? (
              <p className="border-b-2 border-ink pb-3 font-serif text-[32px] leading-[1.1] tracking-[-0.01em] sm:text-[38px]">
                {q || <span className="text-ink-3/45">{mode === "crowd" ? "Set a trader target below and the question writes itself." : "Set a price rule below and the question writes itself."}</span>}
              </p>
            ) : (
            <div className="relative">
              <textarea
                value={question}
                onChange={(e) => setQuestion(e.target.value.replace(/\n/g, " "))}
                rows={2}
                maxLength={LIMITS.question + 20}
                placeholder="Will SOL close above $300 on Dec 31?"
                aria-label="Question"
                aria-invalid={touched && !!errors.question}
                className="w-full resize-none border-b-2 border-ink bg-transparent pb-3 font-serif text-[32px] leading-[1.1] tracking-[-0.01em] outline-none placeholder:text-ink-3/45 sm:text-[38px]"
              />
              <span className={cx("num absolute bottom-3 right-0 text-[11px]", q.length > LIMITS.question ? "text-no" : "text-ink-3")}>
                {q.length}/{LIMITS.question}
              </span>
            </div>
            )}
            <Err show={touched} msg={errors.question} />
            {!question && !isAuto ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="text-[12px] text-ink-3">Try:</span>
                {EXAMPLES.map((ex) => (
                  <button
                    key={ex.q}
                    type="button"
                    onClick={() => {
                      setQuestion(ex.q);
                      setRules(ex.r);
                      setCategory(ex.c);
                    }}
                    className="rounded-full border border-ink/15 px-3 py-1 text-[12px] text-ink-2 transition-colors hover:border-ink hover:text-ink"
                  >
                    {ex.q}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="mt-5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Category">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={cat === c}
                  disabled={isAuto}
                  onClick={() => setCategory(c)}
                  className={cx("rounded-full border px-3 py-1 text-[13px] transition-colors disabled:opacity-40", cat === c ? "border-ink bg-ink text-paper" : "border-ink/20 text-ink-2 hover:border-ink")}
                >
                  {c}
                </button>
              ))}
            </div>
          </Section>

          <Section n="02" title="How it resolves" hint="Traders price your rules, not your intentions. Be specific.">
            <div className="mb-3 grid grid-cols-3 gap-1 rounded-full border border-ink/15 bg-card p-1" role="radiogroup" aria-label="Resolution">
              {(
                [
                  ["rules", "Write the rules"],
                  ["auto", "Price"],
                  ["crowd", "Settles on itself"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={mode === k}
                  onClick={() => setMode(k)}
                  className={cx("h-9 rounded-full text-[13px] font-semibold transition-colors", mode === k ? "bg-ink text-paper" : "text-ink-2 hover:text-ink")}
                >
                  {label}
                </button>
              ))}
            </div>
            {mode === "crowd" ? (
              <CrowdRuleFields target={crowdTarget} setTarget={setCrowdTarget} rule={ruleProblem ? null : rule} />
            ) : isAuto ? (
              <AutoRuleFields asset={asset} setAsset={setAsset} op={op} setOp={setOp} target={target} setTarget={setTarget} spot={spot} rule={ruleProblem ? null : rule} />
            ) : (
            <>
            <textarea
              value={rules}
              onChange={(e) => setRules(e.target.value)}
              rows={3}
              placeholder="YES if… according to… at close."
              aria-label="Resolution rules"
              className="w-full resize-none rounded-2xl border border-ink/20 bg-card px-4 py-3 text-[15px] leading-relaxed outline-none placeholder:text-ink-3/60 focus:border-ink"
            />
            <input
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="Source link (optional) · https://…"
              aria-label="Resolution source"
              inputMode="url"
              className="mt-2 h-11 w-full rounded-full border border-ink/20 bg-card px-4 text-[14px] outline-none placeholder:text-ink-3/60 focus:border-ink"
            />
            <Err show={touched || !!source} msg={errors.source} />
            <ByteMeter left={left} />
            </>
            )}
            <Err show={touched} msg={errors.auto} />
            <Err show msg={errors.bytes} />
          </Section>

          <Section n="03" title="Opening odds" hint="Where you think it starts. Traders take it from there.">
            <div className="flex items-end justify-between gap-4">
              <p className="font-serif text-[88px] leading-[0.8] tracking-[-0.04em]">
                <span className={odds >= 50 ? "text-yes" : "text-no"}>{odds}%</span>
              </p>
              <p className="pb-1 text-right font-serif text-[20px] italic text-ink-2">{odds <= 15 ? "a long shot" : odds < 40 ? "unlikely" : odds <= 60 ? "a coin flip" : odds < 85 ? "likely" : "near certain"}</p>
            </div>
            <input
              type="range"
              min={1}
              max={99}
              value={odds}
              onChange={(e) => setOdds(Number(e.target.value))}
              aria-label="Opening YES odds"
              className="odds-range mt-5 w-full"
              style={{ ["--p" as string]: `${odds}%` }}
            />
            <div className="num mt-2 flex justify-between text-[12px] font-semibold">
              <span className="text-yes">YES {odds}¢</span>
              <span className="text-no">NO {100 - odds}¢</span>
            </div>
          </Section>

          <Section n="04" title="Pool & clock" hint="Deeper pools hold their odds steadier. Liquidity tightens toward close.">
            <p className="kicker">Seed liquidity</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {LIQUIDITY.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => {
                    setLiquidity(l);
                    setCustomLiq(false);
                  }}
                  className={cx("num h-10 rounded-full border px-4 text-[14px] font-semibold transition-colors", !customLiq && liquidity === l ? "border-ink bg-ink text-paper" : "border-ink/20 hover:border-ink")}
                >
                  ${l}
                </button>
              ))}
              <label className={cx("flex h-10 items-center rounded-full border pl-4 pr-2 text-[14px] transition-colors", customLiq ? "border-ink" : "border-ink/20")}>
                <span className="text-ink-3">$</span>
                <input
                  type="number"
                  min={5}
                  max={10000}
                  placeholder="Custom"
                  value={customLiq ? liquidity || "" : ""}
                  onFocus={() => setCustomLiq(true)}
                  onChange={(e) => {
                    setCustomLiq(true);
                    setLiquidity(Number(e.target.value));
                  }}
                  aria-label="Custom liquidity"
                  className="num w-20 bg-transparent px-1 font-semibold outline-none placeholder:font-normal placeholder:text-ink-3"
                />
              </label>
            </div>
            <Err show msg={errors.liquidity} />

            <p className="kicker mt-6">Trading closes in</p>
            <div className="mt-2 grid grid-cols-3 gap-1 rounded-2xl border border-ink/15 bg-card p-1 sm:grid-cols-6 sm:rounded-full">
              {DURATIONS.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => setDuration(d.value)}
                  className={cx("h-9 rounded-full text-[13px] font-medium transition-colors", duration === d.value ? "bg-ink text-paper" : "text-ink-2 hover:text-ink")}
                >
                  {d.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setDuration("custom");
                  if (!closeAt && now) setCloseAt(Math.ceil((now + 7 * 86400) / 3600) * 3600);
                }}
                className={cx("h-9 rounded-full text-[13px] font-medium transition-colors", custom ? "bg-ink text-paper" : "text-ink-2 hover:text-ink")}
              >
                Custom
              </button>
            </div>
            {custom ? (
              <label className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-ink/15 bg-card px-4 py-3">
                <span className="text-[13px] font-semibold">Closes at</span>
                <input
                  type="datetime-local"
                  value={closeAt ? toLocalInput(closeAt) : ""}
                  min={now ? toLocalInput(now + 660) : undefined}
                  max={now ? toLocalInput(now + 365 * 86400) : undefined}
                  onChange={(e) => setCloseAt(fromLocalInput(e.target.value))}
                  aria-label="Close date and time"
                  className="num min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none [color-scheme:light] dark:[color-scheme:dark]"
                />
                <span className="text-[12px] text-ink-3">{Intl.DateTimeFormat().resolvedOptions().timeZone}</span>
              </label>
            ) : null}
            <Err show msg={errors.close} />
            <p className="num mt-2 text-[12px] text-ink-3">{closes ? `Closes ${closes}` : " "}</p>

            <div className="mt-6 overflow-hidden rounded-2xl border border-ink/10 bg-card px-3 pt-3">
              {state ? <PhiCurve state={state} startTs={state.lastAccrualTs} /> : <div className="skeleton aspect-[600/260] w-full" />}
              <div className="grid grid-cols-3 border-t border-rule text-center">
                <Fact k="Move odds 10 pts" v={swing ? `≈ $${swing < 10 ? swing.toFixed(2) : Math.round(swing)}` : "—"} />
                <Fact k="Your fee share" v={isAuto ? "To the resolver" : "1% of volume"} />
                <Fact k="Worst-case loss" v={`$${liquidity || 0}`} />
              </div>
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-ink-3">
              The black curve is your pool today. The faint ones show it at open and near close: as time runs out, L<sub>eff</sub> = L₀√(T−t) shrinks, so the same dollar moves the odds further and the price converges on the answer.
            </p>
          </Section>

          <div className="sticky bottom-3 z-20 glass-pop rounded-3xl p-4 lg:static">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 text-[13px] leading-snug text-ink-2">
                <p className="font-semibold text-ink">
                  Deposit ${liquidity || 0} · opens at {odds}% YES
                </p>
                <p className="num text-[12px] text-ink-3">{wallet.publicKey ? (portfolio ? `${usdc.toFixed(2)} test USDC available` : "Loading balance…") : "Connect a wallet or use an instant one"}</p>
              </div>
              <Button type="submit" size="lg" variant={short ? "paper" : "ink"} disabled={busy || funding} className="min-w-[200px]">
                {busy || funding ? <Spinner /> : null}
                {!wallet.publicKey ? "Connect to publish" : short ? "Get free test USDC" : busy ? "Publishing…" : "Publish market"}
              </Button>
            </div>
          </div>
        </form>

        <aside className="min-w-0 lg:sticky lg:top-6 lg:self-start">
          <div className="flex items-center justify-between">
            <p className="kicker">Live preview</p>
            <div className="flex gap-1 rounded-full bg-paper-2 p-1 text-[12px] font-semibold">
              {(
                [
                  ["blink", "Blink on X"],
                  ["card", "Front page"],
                ] as const
              ).map(([k, label]) => (
                <button key={k} type="button" onClick={() => setTab(k)} className={cx("rounded-full px-3 py-1 transition-colors", tab === k ? "bg-ink text-paper" : "text-ink-2 hover:text-ink")}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }} className="mt-3">
              {tab === "blink" ? (
                <div className="rounded-[28px] bg-[#0f1419] p-4">
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="grid size-9 place-items-center rounded-full bg-paper font-serif text-[18px] text-ink">H</span>
                    <div className="text-[13px] leading-tight">
                      <p className="font-bold text-[#e7e9ea]">You</p>
                      <p className="text-[#71767b]">@you · now</p>
                    </div>
                  </div>
                  <p className="mb-3 text-[15px] leading-snug text-[#e7e9ea]">{q ? `Calling it: ${odds}% this happens. Prove me wrong 👇` : "Your post, with the market attached 👇"}</p>
                  <BlinkPreview static={blink} live={false} />
                </div>
              ) : (
                <div className="pointer-events-none rounded-3xl border border-ink/10 bg-card p-5">
                  <MarketCard m={draft} />
                </div>
              )}
            </motion.div>
          </AnimatePresence>
          <p className="mt-3 text-[12px] leading-relaxed text-ink-3">
            {tab === "blink"
              ? "This is the Action your link serves. Paste the market URL on X (or in any Blink client) and these buttons trade straight from the feed."
              : "How your market will look on the Hunch front page."}
          </p>
        </aside>
      </div>
    </div>
  );
}

function Section({ n, title, hint, children }: { n: string; title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-ink pt-4">
      <div className="mb-4 flex items-baseline gap-3">
        <span className="num text-[12px] font-semibold text-ink-3">{n}</span>
        <div>
          <h2 className="font-serif text-[26px] leading-none">{title}</h2>
          <p className="mt-1 text-[13px] text-ink-3">{hint}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function Err({ show, msg }: { show: boolean; msg: string | null }) {
  return (
    <AnimatePresence initial={false}>
      {show && msg ? (
        <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-2 text-[13px] text-no" role="alert">
          {msg}
        </motion.p>
      ) : null}
    </AnimatePresence>
  );
}

/** Market metadata lives in the creation transaction itself, so space is finite. */
function ByteMeter({ left }: { left: number }) {
  const used = Math.min(1, Math.max(0, 1 - left / LIMITS.memoPlusName));
  return (
    <div className="mt-3 flex items-center gap-3">
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-paper-2">
        <div className={cx("h-full rounded-full transition-[width] duration-300", left < 0 ? "bg-no" : left < 40 ? "bg-mark" : "bg-ink/50")} style={{ width: `${used * 100}%` }} />
      </div>
      <span className={cx("num whitespace-nowrap text-[11px]", left < 0 ? "text-no" : "text-ink-3")} title="Question, rules and link are written on-chain in the creation transaction.">
        {left} bytes of on-chain space left
      </span>
    </div>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="px-2 py-2.5">
      <p className="num text-[15px] font-semibold">{v}</p>
      <p className="text-[11px] text-ink-3">{k}</p>
    </div>
  );
}

/** Unix seconds to a datetime-local value in the viewer's timezone. */
function toLocalInput(ts: number): string {
  const d = new Date(ts * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A datetime-local value (viewer's timezone) to unix seconds. */
function fromLocalInput(v: string): number | null {
  if (!v) return null;
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? Math.floor(t / 1000) : null;
}

/** Live price for the auto-resolve target hint. */
function useSpot(asset: AutoAsset | null): number | null {
  const [spot, setSpot] = useState<{ asset: AutoAsset; price: number } | null>(null);
  useEffect(() => {
    if (!asset) return;
    let alive = true;
    const load = () =>
      fetch(`/api/price?asset=${asset}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((b: { price?: number } | null) => {
          if (alive && b?.price) setSpot({ asset, price: b.price });
        })
        .catch(() => {});
    void load();
    const t = setInterval(load, 15_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [asset]);
  return spot && spot.asset === asset ? spot.price : null;
}

function CrowdRuleFields(props: { target: string; setTarget: (t: string) => void; rule: AutoRule | null }) {
  const { target, setTarget, rule } = props;
  const pill = (on: boolean) => cx("h-10 rounded-full border px-4 text-[14px] font-semibold transition-colors", on ? "border-ink bg-ink text-paper" : "border-ink/20 hover:border-ink");
  return (
    <div className="rounded-2xl border border-ink/15 bg-card p-4">
      <p className="text-[14px] leading-relaxed">
        A market about itself. Traders bet on whether <b>this market</b> will draw enough different people before it closes. YES holders win by bringing friends; NO holders are betting the hype fizzles.
      </p>
      <p className="kicker mt-4">YES if it reaches</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {["5", "10", "25", "50"].map((n) => (
          <button key={n} type="button" onClick={() => setTarget(n)} className={pill(target === n)}>
            {n}
          </button>
        ))}
        <label className="flex h-10 items-center rounded-full border border-ink/20 pl-4 pr-3 text-[14px] focus-within:border-ink">
          <input
            type="number"
            min={CROWD_MIN}
            max={CROWD_MAX}
            step={1}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            aria-label="Traders needed for YES"
            className="num w-16 bg-transparent font-semibold outline-none"
          />
          <span className="text-ink-3">traders</span>
        </label>
      </div>
      <p className="mt-4 text-[13px] leading-relaxed text-ink-2">{rule ? autoExplain(rule) : `Pick a target between ${CROWD_MIN} and ${CROWD_MAX} traders.`}</p>
      <p className="mt-2 text-[12px] leading-relaxed text-ink-3">
        Hunch&apos;s resolver becomes the market&apos;s on-chain authority so it can count and settle it for you. That means the creator&apos;s half of the trading fee goes to the resolver, and you pay the market&apos;s rent (about 0.028 SOL) to it up front.
      </p>
    </div>
  );
}

function AutoRuleFields(props: {
  asset: AutoAsset;
  setAsset: (a: AutoAsset) => void;
  op: AutoOp;
  setOp: (o: AutoOp) => void;
  target: string;
  setTarget: (t: string) => void;
  spot: number | null;
  rule: AutoRule | null;
}) {
  const { asset, setAsset, op, setOp, target, setTarget, spot, rule } = props;
  const pill = (on: boolean) => cx("h-10 rounded-full border px-4 text-[14px] font-semibold transition-colors", on ? "border-ink bg-ink text-paper" : "border-ink/20 hover:border-ink");
  return (
    <div className="rounded-2xl border border-ink/15 bg-card p-4">
      <p className="kicker">Asset</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {AUTO_ASSETS.map((a) => (
          <button key={a} type="button" onClick={() => setAsset(a)} className={pill(asset === a)}>
            {a}
          </button>
        ))}
      </div>
      <p className="kicker mt-4">YES if the price at close is</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setOp(">=")} className={pill(op === ">=")}>
          At or above
        </button>
        <button type="button" onClick={() => setOp("<")} className={pill(op === "<")}>
          Below
        </button>
        <label className="flex h-10 items-center rounded-full border border-ink/20 pl-4 pr-2 text-[14px] focus-within:border-ink">
          <span className="text-ink-3">$</span>
          <input
            type="number"
            min={0}
            step="any"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder={spot ? spot.toFixed(2) : "Target"}
            aria-label="Target price in USD"
            className="num w-28 bg-transparent px-1 font-semibold outline-none placeholder:font-normal placeholder:text-ink-3"
          />
        </label>
      </div>
      <p className="num mt-2 text-[12px] text-ink-3">
        {spot ? (
          <>
            {asset} is ${spot.toLocaleString("en-US", { maximumFractionDigits: 2 })} now ·{" "}
            <button type="button" className="underline underline-offset-2 hover:text-ink" onClick={() => setTarget(spot.toFixed(2))}>
              use it
            </button>
          </>
        ) : (
          "Loading live price…"
        )}
      </p>
      <p className="mt-4 text-[13px] leading-relaxed text-ink-2">{rule ? autoExplain(rule) : "Pick an asset, a direction and a target price."}</p>
      <p className="mt-2 text-[12px] leading-relaxed text-ink-3">
        Hunch&apos;s resolver becomes the market&apos;s on-chain authority so it can settle it for you. That means the creator&apos;s half of the trading fee goes to the resolver, and you pay the market&apos;s rent (about 0.028 SOL) to it up front.
      </p>
    </div>
  );
}
