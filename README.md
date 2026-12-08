# Hunch

**Every take is a market. Every market is a link.**

Hunch turns any yes/no question into a prediction market on Solana, and every
market into a **Blink**: paste the link on X and it unfurls into live odds and
YES/NO buttons people can trade without leaving their feed. Prices come from
Paradigm's **pm-AMM** (Spark's on-chain implementation), the AMM designed for
outcome tokens that expire.

> **Live:** https://hunch-olive.vercel.app (devnet)
>
> **Videos:** [demo](https://youtu.be/ATv2LSQK5Zo) · [technical walkthrough](https://youtu.be/B1UQUfEnQdM)
>
> Built for the Solana Foundation *Perps & Prediction Markets* hackathon
> (main track + Spark pm-AMM bounty). Runs on **devnet** with test USDC.

**Traction (devnet, Dec 8):** 28 outside wallets (none of them ours) placed
100 trades worth $37,579 in test USDC, paying $752 in pm-AMM fees, half to the
PREDICT protocol DAO. 13 traded across several markets; most of the rest
arrived as bursts of fresh one-trade wallets on the "reach 25 traders" market,
which settled itself YES at 28 traders. We can't verify those bursts as
separate people. Counted from fees actually paid on
chain; our builder, test and resolver wallets are excluded and tagged *Team*.

**New kinds of market:** markets that [settle on their own trader count](#built-to-be-played-not-just-traded),
[Proof of Foresight](#built-to-be-played-not-just-traded) scores on every profile, and verified
["Called it" cards](#built-to-be-played-not-just-traded) for winning calls.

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

## Built to be played, not just traded

| | |
|---|---|
| **Swipe** (`/play`) | Tinder for predictions: swipe right for YES, left for NO, pick a $1–$25 stake. Every swipe is a real on-chain trade. Ends on a shareable round card. |
| **Leaderboard** (`/leaders`) | Profit, volume and trades per wallet, rebuilt from chain. Badges: 🎯 Sharp, 🔥 Degen, 🐋 Whale, 🧠 Contrarian. Market creators and the team's own builder/test wallets are tagged (*Creator*, *Team*) and excluded from badges, so badges go to outside traders. |
| **Duels** | "I bet YES. Take the other side?" A challenge link opens the market with the opposite side preselected, and its X preview shows the challenge. |
| **Opinions** | Comments on every market, each one a memo signed by its author and tagged with the side they hold ("YES holder"), with a YES/NO sentiment bar. |
| **Profiles + usernames** (`/u/<wallet or name>`) | Rank, badges, P&L, trades, positions, markets created and opinions. Pick an `@name`: it's claimed by a memo your wallet signs, first come first served, and shows everywhere on the site. |
| **Markets that settle on themselves** | Pick *Settles on itself* when creating: "Will this market reach 25 traders by close?" At close Hunch's resolver counts the different wallets that bought $1+ in that market, straight from its on-chain trades (paging through every signature), and resolves YES if the target is met. One wallet counts once however much it trades, and team wallets don't count. The count is written on-chain with the result (`hunch:auto:TRADERS=<n>@chain`), and the market page shows a live *n / target* meter. YES holders win by bringing people in, so the market markets itself. |
| **Proof of Foresight** | Every profile scores how good a trader's calls are, not how big: each buy in a resolved market is a forecast at the price paid. **Edge** (average of outcome − price, in points), **hit rate**, **Brier score**, and a calibration chart (longshots, toss-ups, favorites: how often they won vs the price paid). Each buy counts once, so size can't buy a score, and markets you created don't count. Edge is also a leaderboard column. |
| **"Called it" cards** (`/called/<market>/<sig>`) | Every winning buy becomes a shareable card: "@name bought YES at 23¢ on Dec 5. It happened." The card and its X preview are rebuilt from the transaction itself: Hunch checks it's a buy on that market, the market resolved, and the side won, so it can't be faked. Listed under *Called it* on each profile. |
| **Auto-resolving markets** | Pick *Price* when creating (SOL, BTC or ETH, above or below a target). The rule is stored on-chain with the question; at close Hunch's resolver reads the 1-minute closing candle (Binance, Coinbase as backup) and resolves the market itself, writing the price it used in a memo. It runs when anyone loads markets, plus a 10-minute GitHub Action and a daily Vercel cron. |
| **Live pulse** | Trades by anyone pop up on the market page as they land, with a price flash. |
| **Embeds** | `/embed/m/<id>` is a live odds card for any blog or site (`?theme=light|dark`). |
| **Search** | Press `/`. Paste a wallet to open its profile, a market link to open it; a search with no results offers to create that market. |
| **Full lifecycle** | Every market page shows Created → First trade → Closes → Resolved → Paid out, each step linked to its transaction. The *Settled* filter shows finished markets. |

## What's inside

| | |
|---|---|
| **Blinks, end to end** | `actions.json`, GET cards whose content depends on market state (open: trade; closed: disabled; resolved: claim), POST trade/sell/claim/create, action chaining (`links.next`) to completion messages, CORS + `X-Blockchain-Ids`, Action spec 2.4. |
| **pm-AMM, exactly** | `src/lib/pm-math.ts` is a float port of the program's math (Φ, Φ⁻¹, `L_eff = L₀√(T−t)`, accrual, bisection swap solver, fee floors). Quotes match devnet simulation to the micro-unit (5.911476 YES quoted 5.91; 44.67411 NO quoted 44.67). |
| **No database** | Create transactions reference a fixed *registry* address and trades reference a *tape* address, as extra read-only accounts on the ComputeBudget instruction. `getSignaturesForAddress` on those two keys gives you every Hunch market and trade, from any client. Market metadata (question, rules, source, category) rides in a Memo in the create transaction. |
| **Fits in one packet** | Create = initialize market + first deposit + metadata memo + registry tag, budgeted to Solana's 1,232-byte limit (worst case: 1,203 bytes, enforced by a test). The create form shows the on-chain bytes left as you type. |
| **One write path** | The site's trade panel calls the same Action endpoints the Blinks use, then signs, relays and confirms. Whatever works on hunch works in the feed. |
| **Instant wallet, locked down** | Visitors without a wallet get one in a tap, funded with test USDC plus fee SOL. Its private key is a **non-extractable WebCrypto Ed25519 key**: the browser signs with it but no script, extension or Hunch itself can read it. A backup copy is encrypted under a **user-chosen PIN** (PBKDF2-SHA256, 600k rounds, AES-GCM); copying the key always asks for the PIN, and 5 wrong tries lock it for 5 minutes. Wallet Standard wallets (Phantom, Backpack, Solflare…) work too; on phones, Android gets Mobile Wallet Adapter and every phone gets *Open in Phantom / Solflare* links that load Hunch inside the wallet app. |
| **Fees covered** | New wallets get 0.02 devnet SOL from a sponsor key, and a *SOL for fees* button tops up wallets that run low (rate-limited per wallet and per hour). |
| **Live images** | Blink icons and link previews are generated per market (`/api/img/m/[id]`) with the current odds and sparkline, cache-busted by price bucket so the feed card stays current. The create page previews the exact image before the market exists. |

### Pages

- `/`: front page. Hero with live stats, lead market, second stories, search, and a ranked grid with category and sort filters (trending, new, closing soon, settled).
- `/m/[id]`: market. Odds, step chart with crosshair, rules / activity / *under the hood* (the live Φ curve with your trade previewed on it), trade panel, your position, creator controls, and a working Blink preview with share links.
- `/create`: question, rules (with an on-chain byte meter), opening-odds slider, liquidity, and a close time (presets or a custom date and time), the pool your deposit will create drawn on the pm-AMM curve, and a live Blink / front-page preview.
- `/portfolio`: net worth, positions marked to the pm-AMM price, one-tap cash-out and claim, your markets with resolve prompts.
- `/play`, `/leaders`, `/u/[address]`, `/embed/m/[id]`: see above.
- `/how`: an interactive explainer. Drag the clock and watch the same $100 trade move the odds more as the deadline approaches.

## Architecture

```
X post ──▶ Blink client ──GET /actions.json──▶ /api/actions/m/:id   (card: odds image + buttons)
                        ──POST ?side=yes&amount=5──▶ build swap tx (quote, 3% slippage, ATAs, tape tag)
                        ◀── base64 tx ── wallet signs ──▶ Solana: pm-AMM program
                        ──POST links.next──▶ /done (completion message, cache refresh)

hunch.app ──▶ same Action endpoints ──▶ sign (adapter or instant wallet) ──▶ /api/tx relay + confirm

Read side:  getSignaturesForAddress(REGISTRY | TAPE | comment tag | NAMES) ──▶ parse memos, balance deltas, logs
            ──▶ market list, price history (replayed through the curve), live tape, portfolios,
                leaderboard, profiles, opinions, usernames
```

```
src/
  app/
    api/actions/…        Solana Actions: market trade/sell, claim, create, done
    actions.json/        Blink URL mapping
    api/img/…            OG / Blink images (market, draft preview, create)
    api/markets|tape|portfolio|tx|refresh|faucet|gas
    api/leaders|profile|comments|names
    page.tsx, m/[id], create, portfolio, how, play, leaders, u/[address], embed
  components/            UI (trade panel, Φ curve, charts, Blink preview, wallet…)
  lib/
    pm-math.ts           pm-AMM math port (+ tests)
    tx.ts                transaction builders (+ packet-size test)
    meta.ts              on-chain metadata codec and byte budget
    names.ts             username rules + first-claim-wins replay (+ tests)
    blink.ts             market → Action card
    server/chain.ts      chain reads: registry, activity, history, portfolio, leaders, profiles, opinions, names
    server/sponsor.ts    rate-limited fee SOL from the sponsor key
    server/cache.ts      in-flight dedupe + TTL + stale fallback
    client/key-vault.ts  instant-wallet key store: non-extractable signing key + PIN-encrypted backup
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
| `HUNCH_SPONSOR_SECRET` | Optional. JSON byte array of a devnet keypair that pays fee SOL to new and low wallets. Without it, *SOL for fees* falls back to the public devnet airdrop. Keep it out of git. |
| `HUNCH_RESOLVER_SECRET` | Optional. JSON byte array of the keypair that owns and resolves auto markets. Falls back to `HUNCH_SPONSOR_SECRET`; without either, auto-resolve is off. |
| `HUNCH_TEAM_WALLETS` | Optional. Comma-separated wallets to tag as *Team* on the leaderboard (added to the built-in list); they're listed but never win badges. |

Checks:

```bash
pnpm typecheck && pnpm lint && pnpm test   # unit tests: math, tx size, usernames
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

- **Auto markets are resolved by Hunch's resolver**, the market's on-chain authority, strictly by the rule stored at creation; the price or trader count it used is written on-chain with the result, so anyone can check it. Crowd markets count unique wallets, which resists one wallet trading back and forth, but someone willing to fund several wallets could still push the count: treat them as a social game, not a sybil-proof oracle. The creator repays the market's rent to the resolver up front, and the creator's half of the fee goes to the resolver.
- **Other markets are resolved by their creator**, after trading closes, by the rules
  published on-chain at creation (they can't be edited after people trade). This
  is how every pm-AMM market works today. The UI says so on every market; an
  oracle or a dispute window is the natural next step.
- Devnet only: test USDC has no value. The faucet is the pm-AMM devnet faucet
  and has a daily cap.
- History is rebuilt from chain data, so its depth depends on your RPC.
- The instant wallet is for test funds. Anyone using the same unlocked browser
  can trade with it (one-tap trading is the point); the PIN guards copying the key.
  Pages send `frame-ancestors 'none'` so no other site can frame a Trade button
  (only the read-only embed card can be framed).
- Usernames and opinions are permanent on-chain memos. A name can be changed or
  cleared, which frees it for others.

## Roadmap

- Optimistic resolution with a bond and challenge window, and oracle-signed prices (e.g. Pyth) for auto markets.
- LP deposits from the market page (the program supports it; the UI seeds only at create).
- Resolution track records on creator profiles.
- Blink unfurl registration and a mainnet deployment once pm-AMM ships there.

## License

MIT
