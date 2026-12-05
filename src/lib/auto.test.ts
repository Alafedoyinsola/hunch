import { describe, expect, it } from "vitest";
import { autoOutcome, autoProblem, countCrowd, decodeAuto, encodeAuto, parseAuto, type AutoRule } from "./auto";
import { decodeMeta, encodeMeta, validateCreate } from "./meta";

const rule: AutoRule = { asset: "SOL", op: ">=", target: 60 };

describe("auto-resolve rules", () => {
  it("round-trips through the memo wire form", () => {
    expect(decodeAuto(encodeAuto(rule))).toEqual(rule);
    expect(decodeAuto(["DOGE", ">=", 1])).toBeUndefined();
    expect(decodeAuto(["SOL", ">", 1])).toBeUndefined();
    expect(decodeAuto(["SOL", ">=", -1])).toBeUndefined();
    expect(decodeAuto("nope")).toBeUndefined();
  });

  it("decides the outcome at the boundary as the rules say", () => {
    expect(autoOutcome(rule, 60)).toBe("yes");
    expect(autoOutcome(rule, 59.99)).toBe("no");
    const below: AutoRule = { asset: "BTC", op: "<", target: 100_000 };
    expect(autoOutcome(below, 99_999)).toBe("yes");
    expect(autoOutcome(below, 100_000)).toBe("no");
  });

  it("validates input", () => {
    expect(autoProblem(rule)).toBeNull();
    expect(autoProblem({ ...rule, target: 0 })).toMatch(/target/);
    expect(autoProblem({ ...rule, target: NaN })).toMatch(/target/);
    expect(autoProblem({ op: ">=", target: 1 })).toMatch(/SOL/);
  });

  it("survives the on-chain metadata round trip, and plain markets stay plain", () => {
    const { meta, name } = validateCreate({ question: "Will SOL be at or above $60 at close?", rules: "Auto rule", category: "Crypto", auto: rule });
    expect(decodeMeta(encodeMeta(meta, name), name)?.auto).toEqual(rule);
    const plain = validateCreate({ question: "Will it snow in London?", rules: "Met Office", category: "Science" });
    expect(decodeMeta(encodeMeta(plain.meta, plain.name), plain.name)?.auto).toBeUndefined();
  });
});

describe("crowd markets (settle on their own traders)", () => {
  const crowd: AutoRule = { asset: "TRADERS", op: ">=", target: 3 };
  it("round-trips and validates", () => {
    expect(decodeAuto(encodeAuto(crowd))).toEqual(crowd);
    expect(decodeAuto(["TRADERS", ">=", 1])).toBeUndefined();
    expect(decodeAuto(["TRADERS", "<", 5])).toBeUndefined();
    expect(decodeAuto(["TRADERS", ">=", 2.5])).toBeUndefined();
    expect(parseAuto({ asset: "TRADERS", target: "10" })).toEqual({ asset: "TRADERS", op: ">=", target: 10 });
    expect(parseAuto({ asset: "TRADERS", target: "0" })).toMatch(/at least/);
  });
  it("counts unique wallets that bought $1+, excluding team wallets and late trades", () => {
    const t = (trader: string, usdc: number, kind = "buy", ts = 100) => ({ trader, usdc, kind, ts });
    const trades = [
      t("a", 600_000), t("a", 600_000), // two small buys add up to $1.20: counts once
      t("b", 5_000_000), t("b", 5_000_000), // one wallet, many trades: counts once
      t("c", 500_000), // under $1: doesn't count
      t("d", 9_000_000, "sell"), // sells don't count
      t("team", 9_000_000), // team wallet: doesn't count
      t("late", 9_000_000, "buy", 999), // after close
    ];
    const n = countCrowd(trades, { endTs: 500, exclude: new Set(["team"]) });
    expect(n).toBe(2);
    expect(autoOutcome(crowd, n)).toBe("no");
    expect(autoOutcome(crowd, 3)).toBe("yes");
  });
});
