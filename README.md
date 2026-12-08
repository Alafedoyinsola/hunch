# Hunch

**Every take is a market. Every market is a link.**

Hunch turns any yes/no question into a prediction market on Solana, and every
market into a **Blink**: a link that renders live odds and YES/NO buttons in
any Blink client, so people can trade where the argument is happening. Prices
come from Paradigm's **pm-AMM** (PREDICT · Spark's on-chain program), the AMM
designed for outcome tokens that expire.

> **Live:** https://hunch-olive.vercel.app (Solana devnet, test USDC)
>
> **Videos:** [demo](https://youtu.be/ATv2LSQK5Zo) · [technical walkthrough](https://youtu.be/B1UQUfEnQdM)
>
> Built for the Solana Foundation *Perps & Prediction Markets* hackathon:
> main track and the PREDICT · Spark *Best use of the pm-AMM* bounty.

## Traction

As of Dec 8, **28 outside wallets** (none of them ours) placed **100 trades
worth $37,579** in test USDC and paid **$752 in pm-AMM fees**, half of it to the
PREDICT protocol DAO. 13 of them traded across several markets, and one created
a market of their own.

Most of the rest arrived as bursts of fresh one-trade wallets on the
*"reach 25 traders"* market, which hit its target in a day and settled itself
YES at 28. We can't verify those bursts as separate people, so we say so.

Counted from fees actually paid on chain. Our builder, test and resolver
wallets are excluded and tagged *Team* on the leaderboard. Every trade is
public on devnet.

---

## New: things no prediction market we found does

### Markets that settle on themselves

*"Will this market reach 25 traders by close?"* Pick **Settles on itself** when
creating. At close, Hunch's resolver counts the different wallets that bought
$1 or more in that market, straight from its on-chain trades (paging through
every signature), and resolves YES if the target was met. It writes the count
on-chain with the result: `hunch:auto:TRADERS=28@chain`.

One wallet counts once however much it trades, and team wallets never count.
The market page shows a live *n / target* meter. YES holders win by bringing
people in, so the market markets itself.

### Proof of Foresight

Profit rewards size and luck. Foresight rewards being right early. Every buy in
a resolved market is a forecast at the price paid, and every profile shows:

- **Edge:** the average of (outcome − price paid, fees included), in points.
  Positive means you bought sides the market underpriced.
- **Hit rate** and **Brier score** (0 is perfect, 0.25 is a coin flip).
- **Calibration:** for longshots, toss-ups and favorites, how often they won
  compared with the price paid.

Each buy counts once, so size can't buy a score, and markets you created don't
count. Edge is also a column on the leaderboard.

### "Called it" cards

A winning buy that paid off becomes a shareable card and X preview, for
example *"@opeyemi bought YES at 48¢. It happened."* The card is rebuilt from
the transaction itself: Hunch checks that it's a buy on that market, that the
market resolved, and that the side won and returned more than it cost. A card
can't be edited or faked. Each profile lists its cards under *Called it*.

### See it working on devnet

| What | Proof |
|---|---|
| Crowd market settled YES at 28 traders | [market](https://hunch-olive.vercel.app/m/209383749984273) · [resolve tx](https://explorer.solana.com/tx/2uUFnKuGQ6oGUbSPnG5d9A6vWzu6Xu9UV3qiqNgyu6T5KNoKPwLvEiEMDZcyxEntmnVRGBrkpE5rWaaHapMCSdez?cluster=devnet) |
| Crowd market settled NO, team buy not counted (`TRADERS=0`) | [market](https://hunch-olive.vercel.app/m/176109986197410) · [resolve tx](https://explorer.solana.com/tx/3QZhTqnxwZe89jpwk5Ze71h9MhvEEMxUBe39pR6ayQwPuJFcJeULhjRyooBBNdzeMSYxFhe2Vv1kSpcVrGeN1qaP?cluster=devnet) |
| Price market settled from the SOL closing candle | [market](https://hunch-olive.vercel.app/m/117024505212410) · [resolve tx](https://explorer.solana.com/tx/46yVAn97SCr7HtbRXpC6yLK9J7BFYmF1Zb3JDUbWHK1Lz6xguy5Asg1f1avFWET57qynXSntn7JsZueFyLgLtsfN?cluster=devnet) |
| A real "Called it" card | [@opeyemi, YES at 48¢](https://hunch-olive.vercel.app/called/45992746252850/3yf7ps7ecEWKbXYAcRxcTTZChQBGdeGSYbeRRgFLJwjpKhR5AhQ8quhUt85Jg1w6rjhRsw7AMMDAXGKjvzLHfhbb) |

---

## How it works

Prediction markets live or die on distribution. People argue about the future
on X all day; betting on that argument means leaving the feed, finding an app,
and hoping someone listed the question. Hunch closes that loop:

1. **Ask.** Write the question and rules, pick the opening odds and any close
   time, seed the pool. One transaction creates the pm-AMM market, its
   liquidity and its metadata.
2. **Share.** The market URL is a Solana Action. Blink clients render it as a
   card with the live odds image, `YES · $5`, `NO · $25` and a custom amount.
3. **Trade.** One tap, no extension: an instant wallet is created in the
   browser with test USDC and fee SOL. Phantom, Solflare and Backpack work too.
4. **Settle.** The creator resolves by the rules stored on-chain at creation,
   or the market resolves itself (price and trader-count rules). Winning
   shares pay $1.00 and the Blink becomes a *Claim* button. Creators earn 1% of
   volume, which pays them to ask questions worth trading.

The app is the newsroom around those links: a front page ranked by volume, a
live tape of trades, a portfolio, and a market page with the price chart and
trade panel.

## Built to be played, not just traded

| | |
|---|---|
| **Swipe** (`/play`) | Swipe right for YES, left for NO, pick a $1–$25 stake. Every swipe is a real on-chain trade. Ends on a shareable round card. |
| **Leaderboard** (`/leaders`) | Profit, Edge, volume and trades per wallet, rebuilt from chain. Badges: 🎯 Sharp, 🔥 Degen, 🐋 Whale, 🧠 Contrarian. Market creators and the team's own wallets are tagged (*Creator*, *Team*) and never win badges, so badges go to outside traders. |
| **Duels** | "I bet YES. Take the other side?" A challenge link opens the market with the other side preselected, and its X preview shows the dare. |
| **Opinions** | Comments on every market, each a memo signed by its author and labelled with the side they hold ("YES holder"), with a sentiment bar. |
| **Profiles + usernames** (`/u/<wallet or name>`) | Rank, badges, Proof of Foresight, P&L, trades, *Called it* cards, positions, markets created and opinions. Claim an `@name` with a memo your wallet signs; first come, first served. |
| **Price markets** | Pick *Price* when creating: SOL, BTC or ETH above or below a target. At close the resolver reads the 1-minute closing candle (Binance, Coinbase as backup), resolves, and writes the price it used in a memo. |
| **Live pulse** | Trades by anyone pop up on the market page as they land, with a price flash. |
| **Embeds** | `/embed/m/<id>` is a live odds card for any blog or site (`?theme=light\|dark`). |
| **Search** | Press `/`. Paste a wallet to open its profile or a market link to open it; a search with no results offers to create that market. |
| **Full lifecycle** | Every market page shows Created → First trade → Closes → Resolved → Paid out, each step linked to its transaction. |

## What's inside

| | |
|---|---|
| **Blinks, end to end** | `actions.json`, GET cards that follow market state (open: trade; closed: disabled; resolved: claim), POST trade, sell, claim and create, action chaining (`links.next`) to completion messages, CORS and `X-Blockchain-Ids`, Action spec 2.4. |
| **pm-AMM, exactly** | `src/lib/pm-math.ts` ports the program's math (Φ, Φ⁻¹, `L_eff = L₀√(T−t)`, accrual, the bisection swap solver, fee floors). Quotes match devnet simulation to the micro-unit (5.911476 YES quoted 5.91; 44.67411 NO quoted 44.67). The live Φ curve on every market previews your trade on it. |
| **No database** | Create transactions reference a fixed *registry* address and trades a *tape* address, as extra read-only accounts. `getSignaturesForAddress` on those keys returns every Hunch market and trade, from any client. Metadata (question, rules, source, category, auto rule) rides in a Memo in the create transaction. |
| **Fits in one packet** | Create = initialize market + first deposit + metadata memo + registry tag, within Solana's 1,232-byte limit (worst case 1,203 bytes, enforced by a test). The create form shows the bytes left as you type. |
| **One write path** | The site's trade panel calls the same Action endpoints the Blinks use, then signs, relays and confirms. Whatever works on Hunch works in the feed. |
| **Self-resolving markets** | For price and trader-count markets, Hunch's resolver key becomes the market's on-chain authority and co-signs creation; the creator repays the market's rent to it in the same transaction. The resolver runs after any page load that touches a closed market, plus a scheduled GitHub Action and a daily Vercel cron (`/api/cron/resolve`). It's idempotent. |
| **Instant wallet, locked down** | Visitors without a wallet get one in a tap, funded with test USDC plus fee SOL. Its private key is a **non-extractable WebCrypto Ed25519 key**: the browser signs with it, but no script, extension or Hunch itself can read it. A backup is encrypted under a **user-chosen PIN** (PBKDF2-SHA256, 600k rounds, AES-GCM); copying the key always asks for the PIN, and 5 wrong tries lock it for 5 minutes. Wallet Standard wallets work too; on phones, Android gets Mobile Wallet Adapter and every phone gets *Open in Phantom / Solflare* links. |
| **Fees covered** | New wallets get 0.02 devnet SOL from a sponsor key, and a *SOL for fees* button tops up wallets that run low (rate-limited per wallet and per hour). |
| **Live images** | Blink icons, link previews and Called it cards are generated per market or trade (`/api/img/…`) with current odds and a sparkline. The create page previews the exact image before the market exists. |

### Pages

- `/`: front page. Live stats, lead market, search, and a ranked grid with category and sort filters (trending, new, closing soon, settled).
- `/m/[id]`: market. Odds, step chart, rules (with the live trader meter on crowd markets), activity, *under the hood* (the Φ curve), trade panel, your position, creator controls, and a working Blink preview with share links.
- `/create`: question, three ways to resolve (your rules, price, or *settles on itself*), opening odds, liquidity, close time, the pool drawn on the pm-AMM curve, and a live Blink preview.
- `/portfolio`: positions marked to the pm-AMM price, one-tap cash-out and claim, your markets with resolve prompts.
- `/u/[address]`: profile with Proof of Foresight and Called it cards.
- `/called/[market]/[sig]`: a verified Called it card.
- `/play`, `/leaders`, `/embed/m/[id]`: see above.
- `/how`: an interactive explainer. Drag the clock and watch the same $100 trade move the odds more as the deadline approaches.

## Architecture

```
X post ──▶ Blink client ──GET /actions.json──▶ /api/actions/m/:id   (card: odds image + buttons)
                        ──POST ?side=yes&amount=5──▶ build swap tx (quote, slippage, ATAs, tape tag)
                        ◀── base64 tx ── wallet signs ──▶ Solana: pm-AMM program
                        ──POST links.next──▶ /done (completion message, cache refresh)

hunch site ──▶ same Action endpoints ──▶ sign (adapter or instant wallet) ──▶ /api/tx relay + confirm

Read side:  getSignaturesForAddress(REGISTRY | TAPE | comment tag | NAMES) ──▶ memos, balance deltas, logs
            ──▶ markets, price history (replayed through the curve), tape, portfolios,
                leaderboard, foresight, profiles, opinions, usernames

Resolver:   closed auto market ──▶ closing candle (price) or unique-buyer count (crowd)
            ──▶ resolve tx signed by the market authority + memo with the value used
```

```
src/
  app/
    api/actions/…        Solana Actions: market trade/sell, claim, create, done
    actions.json/        Blink URL mapping
    api/img/…            images: market cards, draft preview, create, Called it
    api/cron/resolve     resolver trigger (cron + GitHub Action)
    api/markets|tape|portfolio|tx|refresh|faucet|gas|price
    api/leaders|profile|comments|names
    page.tsx, m/[id], create, portfolio, how, play, leaders, u/[address], called/[id]/[sig], embed
  components/            UI (trade panel, Φ curve, charts, Blink preview, wallet…)
  lib/
    pm-math.ts           pm-AMM math port (+ tests)
    tx.ts                transaction builders (+ packet-size test)
    meta.ts              on-chain metadata codec and byte budget
    auto.ts              price and crowd rules, unique-trader count (+ tests)
    foresight.ts         edge, hit rate, Brier score, calibration (+ tests)
    names.ts             username rules + first-claim-wins replay (+ tests)
    blink.ts             market → Action card
    og-*.tsx             image layouts
    server/chain.ts      chain reads: registry, activity, history, portfolio, leaders, profiles, opinions, names, Called it
    server/resolver.ts   self-resolving markets: closing prices, trader counts, resolve tx
    server/sponsor.ts    rate-limited fee SOL from the sponsor key
    server/cache.ts      in-flight dedupe + TTL + stale fallback
    client/key-vault.ts  instant-wallet key store: non-extractable signing key + PIN-encrypted backup
    client/…             wallet layer, action runner, queries, clock, toasts
.github/workflows/resolve.yml   scheduled resolver trigger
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
| `SOLANA_RPC_URL` | Server reads. **Use a private devnet RPC** (a free Helius key works). The public endpoint rate-limits `getTransaction`, which history, the tape and portfolios depend on. |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Browser RPC for the wallet adapter. |
| `NEXT_PUBLIC_SITE_URL` | Absolute base URL for Action links and images. Auto-detected on Vercel. |
| `HUNCH_SPONSOR_SECRET` | Optional. JSON byte array of a devnet keypair that pays fee SOL to new and low wallets. Without it, *SOL for fees* falls back to the public devnet airdrop. Keep it out of git. |
| `HUNCH_RESOLVER_SECRET` | Optional. JSON byte array of the keypair that owns and resolves self-resolving markets. Falls back to `HUNCH_SPONSOR_SECRET`; without either, self-resolving markets are off. |
| `HUNCH_TEAM_WALLETS` | Optional. Comma-separated wallets to tag as *Team* (added to the built-in list): listed, never badged, never counted in crowd markets. |

Checks:

```bash
pnpm typecheck && pnpm lint && pnpm test   # unit tests: math, tx size, metadata, auto and crowd rules, foresight, usernames
LIVE=1 pnpm test:live                      # optional: reads devnet (MARKET_ID=… to pin one)
pnpm build
```

Demo markets (`scripts/demo-markets.json`) are created through the same create
Action a user hits:

```bash
pnpm seed -- --dry-run --as <funded-pubkey>   # simulate only, spends nothing
pnpm seed -- --key path/to/keypair.json       # create them for real
```

`scripts/act.mjs` runs any Action as a keypair, exactly like a Blink client
(`node scripts/act.mjs "/api/actions/m/<id>?side=yes&amount=5"`).

### Deploy

Push to Vercel and set the env vars above. Every route is static, partially
prerendered, or a short serverless function; there is no database to provision.

### Try the Blinks

- **In the app:** the market page's *Share as a Blink* panel renders the real
  Action JSON, and its buttons run the real Action.
- **dial.to:** `https://dial.to/?action=solana-action:<site>/api/actions/m/<id>&cluster=devnet`
  (the create Blink is `/api/actions/create`). At the time of writing dial.to's
  deployment is paused by its owner.
- **On X:** unfurling on X requires the domain to be registered in the
  [Dialect Actions registry](https://dial.to/register). Until then, X shows a
  normal link card with the generated odds image.

## Trust model and limits

- **Self-resolving markets** are resolved by Hunch's resolver, the market's
  on-chain authority, strictly by the rule stored at creation. The price or
  trader count it used is written on-chain with the result, so anyone can
  check it. The creator's half of the trading fee goes to the resolver.
- **Crowd markets are a social game, not a sybil-proof oracle.** Counting
  unique wallets stops one wallet trading back and forth, but someone willing
  to make many wallets can push the count, as the bursts on our 25-trader
  market show.
- **Other markets are resolved by their creator** after trading closes, by the
  rules published on-chain at creation (they can't be edited once people
  trade). That's how every pm-AMM market works today, and the UI says so on
  every market.
- **Devnet only:** test USDC has no value. The faucet is the pm-AMM devnet
  faucet and has a daily cap.
- History is rebuilt from chain data, so its depth depends on your RPC.
- The instant wallet is for test funds. Anyone using the same unlocked browser
  can trade with it (one-tap trading is the point); the PIN guards copying the
  key. Pages send `frame-ancestors 'none'`, so no other site can frame a Trade
  button (only the read-only embed can be framed).
- Usernames and opinions are permanent on-chain memos. A name can be changed
  or cleared, which frees it for others.

## Roadmap

- Oracle-signed prices (e.g. Pyth) for price markets, and optimistic
  resolution with a bond and challenge window for the rest.
- Sybil-resistant crowd markets: weight wallets by history or require a
  minimum stake per counted trader.
- LP deposits from the market page (the program supports it; the UI seeds only
  at create).
- Resolution track records on creator profiles.
- Blink unfurl registration on X, and mainnet once the pm-AMM ships there.

## License

[MIT](LICENSE)
