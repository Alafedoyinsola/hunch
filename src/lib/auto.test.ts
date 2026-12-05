import { describe, expect, it } from "vitest";
import { autoOutcome, autoProblem, decodeAuto, encodeAuto, type AutoRule } from "./auto";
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
