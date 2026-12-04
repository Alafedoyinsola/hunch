# Hunch

**Every take is a market. Every market is a link.**

Hunch turns any yes/no question into a prediction market on Solana, and every
market into a **Blink**: paste the link on X and it unfurls into live odds and
YES/NO buttons people can trade without leaving their feed. Prices come from
Paradigm's **pm-AMM** (Spark's on-chain implementation), the AMM designed for
outcome tokens that expire.

> **Live:** https://hunch-olive.vercel.app (devnet)
>
> Built for the Solana Foundation *Perps & Prediction Markets* hackathon
> (main track + Spark pm-AMM bounty). Runs on **devnet** with test USDC.

---

## Why this is a product, not a demo

Prediction markets live or die on distribution. People argue about the future
on X all day; today, betting on that argument means leaving the feed, finding
an app, and hoping someone listed the question. Hunch closes that loop:

1. **Ask.** Write the question and the rules, pick the opening odds and a
   deadline, seed the pool. One transaction creates the market *and* its liquidity.
2. **Share.** The market URL is a Solana Action. On X (and every Blink client)
   it renders as a card with the live odds image, `YES · $5`, `NO · $25`, and a
   custom amount box.
3. **Settle.** The creator resolves it by the rules stored on-chain at creation.
   Winning shares pay $1.00. The creator earns 1% of all volume, which pays them
   to make questions worth trading.

The app itself is the newsroom around those links: a front page ranked by
volume, a live tape of trades, a portfolio, and a market page with the price
chart and the trade panel.

## What's inside

| | |
|---|---|
| **Blinks, end to end** | `actions.json`, GET cards whose content depends on market state (open: trade; closed: disabled; resolved: claim), POST trade/sell/claim/create, action chaining (`links.next`) to completion messages, CORS + `X-Blockchain-Ids`, Action spec 2.4. |
| **pm-AMM, exactly** | `src/lib/pm-math.ts` is a float port of the program's math (Φ, Φ⁻¹, `L_eff = L₀√(T−t)`, accrual, bisection swap solver, fee floors). Quotes match devnet simulation to the micro-unit (5.911476 YES quoted 5.91; 44.67411 NO quoted 44.67). |
| **No database** | Create transactions reference a fixed *registry* address and trades reference a *tape* address, as extra read-only accounts on the ComputeBudget instruction. `getSignaturesForAddress` on those two keys gives you every Hunch market and trade, from any client. Market metadata (question, rules, source, category) rides in a Memo in the create transaction. |
| **Fits in one packet** | Create = initialize market + first deposit + metadata memo + registry tag, budgeted to Solana's 1,232-byte limit (worst case: 1,203 bytes, enforced by a test). The create form shows the on-chain bytes left as you type. |
| **One write path** | The site's trade panel calls the same Action endpoints the Blinks use, then signs, relays and confirms. Whatever works on hunch works in the feed. |
| **Instant wallet** | Visitors without a wallet get a browser-local keypair funded from the pm-AMM faucet: one tap and they're trading. Wallet Standard wallets (Phantom, Backpack, Solflare…) work too. The burner key can be exported from the wallet menu. |
| **Live images** | Blink icons and link previews are generated per market (`/api/img/m/[id]`) with the current odds and sparkline, cache-busted by price bucket so the feed card stays current. The create page previews the exact image before the market exists. |

### Pages

- `/`: front page. Lead market, second stories, a ranked grid with category and sort filters.
- `/m/[id]`: market. Odds, step chart with crosshair, rules / activity / *under the hood* (the live Φ curve with your trade previewed on it), trade panel, your position, creator controls, and a working Blink preview with share links.
- `/create`: question, rules (with an on-chain byte meter), opening-odds slider, liquidity and duration, the pool your deposit will create drawn on the pm-AMM curve, and a live Blink / front-page preview.
- `/portfolio`: net worth, positions marked to the pm-AMM price, one-tap cash-out and claim, your markets with resolve prompts.
- `/how`: an interactive explainer. Drag the clock and watch the same $100 trade move the odds more as the deadline approaches.

## Architecture

```
X post ──▶ Blink client ──GET /actions.json──▶ /api/actions/m/:id   (card: odds image + buttons)
                        ──POST ?side=yes&amount=5──▶ build swap tx (quote, 3% slippage, ATAs, tape tag)
                        ◀── base64 tx ── wallet signs ──▶ Solana: pm-AMM program
                        ──POST links.next──▶ /done (completion message, cache refresh)

hunch.app ──▶ same Action endpoints ──▶ sign (adapter or instant wallet) ──▶ /api/tx relay + confirm

Read side:  getSignaturesForAddress(REGISTRY | TAPE) ──▶ parse memos, balance deltas, logs
            ──▶ market list, price history (replayed through the curve), live tape, portfolios
```

```
src/
  app/
    api/actions/…        Solana Actions: market trade/sell, claim, create, done
    actions.json/        Blink URL mapping
    api/img/…            OG / Blink images (market, draft preview, create)
    api/markets|tape|portfolio|tx|refresh|faucet
    page.tsx, m/[id], create, portfolio, how
  components/            UI (trade panel, Φ curve, charts, Blink preview, wallet…)
  lib/
    pm-math.ts           pm-AMM math port (+ tests)
    tx.ts                transaction builders (+ packet-size test)
    meta.ts              on-chain metadata codec and byte budget
    blink.ts             market → Action card
    server/chain.ts      chain reads: registry, activity, history, portfolio
    server/cache.ts      in-flight dedupe + TTL + stale fallback
    client/…             wallet layer, action runner, queries, clock, toasts
```

Stack: Next.js 16 (App Router, Cache Components / partial prerendering),
React 19, Tailwind v4, motion, TanStack Query, `@solana/web3.js`,
`@pm-amm/sdk` + Anchor, `next/og` for images, Vitest.

## Run it

```bash
pnpm install
cp .env.example .env.local   # add a devnet RPC key (see below)
pnpm dev                     # http://localhost:3000
```

| Variable | Why |
|---|---|
| `SOLANA_RPC_URL` | Server reads. **Use a private devnet RPC** (free Helius key). The public endpoint rate-limits `getTransaction`, which history, the tape and portfolios depend on. |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Browser RPC for the wallet adapter. |
| `NEXT_PUBLIC_SITE_URL` | Absolute base URL for Action links and images. Auto-detected on Vercel. |

Checks:

```bash
pnpm typecheck && pnpm lint && pnpm test   # unit tests: math + tx size
LIVE=1 pnpm test:live                      # optional: reads devnet (MARKET_ID=… to pin one)
pnpm build
```

Demo markets (`scripts/demo-markets.json`) are created through the same create
Action a user hits:

```bash
pnpm seed -- --dry-run --as <funded-pubkey>   # simulate only, spends nothing
pnpm seed -- --key path/to/keypair.json       # create them for real
```

### Deploy

Push to Vercel, set the env vars above, done. Every route is either static,
partially prerendered, or a short serverless function; there is no database to
provision.

### Try the Blinks

- **dial.to:** open `https://dial.to/?action=solana-action:<site>/api/actions/m/<id>&cluster=devnet`
  (the create Blink is at `/api/actions/create`). At the time of writing dial.to's
  deployment is paused by its owner, so the in-app preview below is the reliable way to see it.
- **On X:** unfurling on X requires the domain to be registered in the
  [Dialect Actions registry](https://dial.to/register). Until then, X shows a
  normal link card (with the generated odds image) and the market page renders the Blink.
- **In the app:** the market page's *Share as a Blink* panel renders the real
  Action JSON, and its buttons run the real Action.

## Trust model and limits

- **Resolution is by the market's creator**, after trading closes, by the rules
  published on-chain at creation (they can't be edited after people trade). This
  is how every pm-AMM market works today. The UI says so on every market; an
  oracle or a dispute window is the natural next step.
- Devnet only: test USDC has no value. The faucet is the pm-AMM devnet faucet
  and has a daily cap.
- History is rebuilt from chain data, so its depth depends on your RPC.

## Roadmap

- Optimistic resolution with a bond and challenge window.
- LP deposits from the market page (the program supports it; the UI seeds only at create).
- Creator profiles with resolution track records.
- Blink unfurl registration and a mainnet deployment once pm-AMM ships there.

## License

MIT
