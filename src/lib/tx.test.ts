import { it, expect } from "vitest";
import { Keypair, type Connection } from "@solana/web3.js";
import { buildCreateTx } from "./tx";
import { LIMITS, validateCreate } from "./meta";

const fake = {
  getLatestBlockhash: async () => ({ blockhash: Keypair.generate().publicKey.toBase58(), lastValidBlockHeight: 1 }),
  getTokenAccountBalance: async () => ({ value: { amount: "100000000000" } }),
  getBalance: async () => 10e9,
};

/** Fill rules until validation is at its byte budget, then build the real tx. */
it("the largest valid create tx fits in a packet", async () => {
  const question = "Will the largest possible question, padded with emoji 🚀🚀 and long words, still fit?".repeat(2).slice(0, LIMITS.question);
  let rules = "";
  for (;;) {
    try {
      validateCreate({ question, rules: rules + "é", source: "https://example.com/" + "x".repeat(40), category: "Crypto" });
      rules += "é";
    } catch {
      break;
    }
  }
  const v = validateCreate({ question, rules, source: "https://example.com/" + "x".repeat(40), category: "Crypto" });
  const user = Keypair.generate().publicKey;
  const { tx } = await buildCreateTx(fake as unknown as Connection, user, { ...v, durationSecs: 86400, initialPriceBps: 5000, liquidityRaw: 50e6 });
  const size = tx.serialize().length;
  console.log("create tx bytes:", size, "rules chars:", rules.length);
  expect(size).toBeLessThanOrEqual(1232);
});
