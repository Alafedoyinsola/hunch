import { describe, it, expect } from "vitest";
import { listMarkets, getMarket, liveTape } from "./chain";

// Hits devnet. Run with: LIVE=1 npx vitest run src/lib/server/chain.live.test.ts
describe.runIf(process.env.LIVE)("devnet", () => {
  it("discovers Hunch markets via the registry", async () => {
    const t0 = Date.now();
    const list = await listMarkets();
    const tape = await liveTape();
    console.log("hunch markets:", list.length, "tape:", tape.length, `${Date.now() - t0}ms`);
    expect(Array.isArray(list)).toBe(true);
  }, 60_000);

  it("loads a foreign pm-AMM market by id with history", async () => {
    const id = process.env.MARKET_ID;
    if (!id) return;
    const d = await getMarket(id);
    console.log(d?.name, d?.status, "price", d?.price.toFixed(3), "trades", d?.trades, "vol", d?.volume, "pts", d?.history.length, d?.history.slice(-3));
    expect(d).not.toBeNull();
  }, 120_000);
});
