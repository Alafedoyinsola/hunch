import { describe, expect, it } from "vitest";
import { foresightOf } from "./foresight";

describe("foresight", () => {
  it("scores edge, hit rate and Brier from resolved buys", () => {
    const f = foresightOf([
      { price: 0.2, won: true },
      { price: 0.6, won: true },
      { price: 0.7, won: false },
    ]);
    expect(f.n).toBe(3);
    expect(f.hits).toBe(2);
    // ((1-.2)+(1-.6)+(0-.7))/3 = 0.1667
    expect(f.edge).toBeCloseTo(16.7, 1);
    // (.64+.16+.49)/3 = .43
    expect(f.brier).toBeCloseTo(0.43, 3);
    expect(f.label).toBe("Sharp foresight");
    expect(f.buckets.map((b) => b.n)).toEqual([1, 1, 1]);
  });

  it("needs a few resolved trades before labelling", () => {
    expect(foresightOf([{ price: 0.5, won: true }]).scored).toBe(false);
    expect(foresightOf([]).label).toMatch(/Needs 3/);
  });

  it("calls buying favorites that lose behind the market", () => {
    const f = foresightOf(Array.from({ length: 4 }, () => ({ price: 0.8, won: false })));
    expect(f.edge).toBe(-80);
    expect(f.label).toBe("Behind the market");
  });
});

describe("foresight edge counts fees", () => {
  it("a winning buy above $1 a share has slightly negative edge", () => {
    const f = foresightOf([{ price: 1.02, won: true }]);
    expect(f.edge).toBeCloseTo(-2, 5);
    expect(f.brier).toBe(0);
  });
});
