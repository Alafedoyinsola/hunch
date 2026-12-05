import { describe, expect, it } from "vitest";
import { nameProblem, normalizeName, replayClaims } from "./names";

describe("usernames", () => {
  it("normalizes and validates", () => {
    expect(normalizeName("  @Alice ")).toBe("alice");
    expect(nameProblem("alice")).toBeNull();
    expect(nameProblem("al")).toMatch(/3/);
    expect(nameProblem("al ice")).toMatch(/Letters/);
    expect(nameProblem("hunch_team")).toMatch(/reserved/);
    expect(nameProblem("_x_y")).toMatch(/_/);
    expect(nameProblem("2024")).toMatch(/letter/);
  });

  it("first claim wins", () => {
    const { byAddr, byName } = replayClaims([
      { who: "A", name: "alice" },
      { who: "B", name: "ALICE" },
    ]);
    expect(byName.alice).toBe("A");
    expect(byAddr.B).toBeUndefined();
  });

  it("renaming frees the old name for others", () => {
    const { byAddr, byName } = replayClaims([
      { who: "A", name: "alice" },
      { who: "A", name: "alicia" },
      { who: "B", name: "alice" },
    ]);
    expect(byAddr).toEqual({ A: "alicia", B: "alice" });
    expect(byName.alicia).toBe("A");
  });

  it("an empty claim clears the name", () => {
    const { byAddr, byName } = replayClaims([
      { who: "A", name: "alice" },
      { who: "A", name: "" },
      { who: "B", name: "alice" },
    ]);
    expect(byAddr).toEqual({ B: "alice" });
    expect(byName).toEqual({ alice: "B" });
  });

  it("ignores invalid names", () => {
    expect(replayClaims([{ who: "A", name: "admin" }]).byAddr).toEqual({});
  });
});
