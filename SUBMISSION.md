# Hunch: submission notes

**Track:** Perps & Prediction Markets (main) · Spark pm-AMM bounty
**One line:** Prediction markets that live where the argument is. Every market is a Blink; every price comes from the pm-AMM.

Links to fill in before submitting:

- Live app: https://hunch-olive.vercel.app
- Demo video: https://youtu.be/ATv2LSQK5Zo
- Repo: https://github.com/Alafedoyinsola/hunch
- Example market: https://hunch-olive.vercel.app/m/228297356924744
- Same market as a Solana Action (the JSON every Blink client renders): https://hunch-olive.vercel.app/api/actions/m/228297356924744
- Blink URL mapping: https://hunch-olive.vercel.app/actions.json
- The Blink, rendered: open any market page and scroll to *Share as a Blink*. Its buttons run the real Action. (dial.to, the usual public Blink viewer, is currently offline: its deployment is paused by its owner.)

## Two-minute demo script

1. **(0:00) The hook.** On the front page: "Everyone on X has a take. Hunch makes each one a market you can trade from the post."
2. **(0:15) Create.** `/create` → tap an example question. Point out the live Blink preview updating with the real odds image, the opening-odds slider, and the curve: "this is the exact pool my $25 seeds on the pm-AMM." Publish with the instant wallet: no extension, one tap.
3. **(0:45) Share.** "Hot off the press" banner → *Post on X*, then scroll to *Share as a Blink*: the market is a Blink with `YES · $5`, `NO · $25`, and a custom amount.
4. **(1:05) Trade from the Blink.** Tap a button on the Blink card. Back on Hunch the trade appears in the live tape and on the chart within seconds, with no backend database.
5. **(1:25) Why pm-AMM.** `/how`: drag the clock from 1 week to 5 minutes and watch the same $100 move the odds further. "Liquidity tightens as the deadline nears, so prices converge on the answer and LPs face a constant loss rate."
6. **(1:45) Settle.** On a closed market the creator resolves it, and the Blink turns into a *Claim winnings* button.

## How it maps to the judging question: "could this be a real product people will actually use?"

- **Distribution built in.** The unit of the product is a link that works inside X, which is where prediction-market arguments already happen.
- **Zero-friction onboarding.** An instant wallet funded from the faucet means a first-time visitor trades in one tap; real wallets work too.
- **An incentive to make good markets.** Creators earn 1% of volume, so they want to ask questions people will trade and to share them.
- **Honest about trust.** Creator resolution is shown on every market, and the rules are immutable on-chain metadata.
- **Engineering that holds up.**
  - The quote math matches the program to the micro-unit.
  - Create transactions are packet-size tested.
  - There is no database, so the app can't drift from the chain.
  - One write path is shared by the app and the Blinks.
  - Typecheck, lint, unit tests and the production build all pass.
