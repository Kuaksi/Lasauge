import { describe, expect, it } from "vitest";
import { ANSWER_TIERS } from "./config";
import { BLESSING_TABLE, addBlessing, blessingsFor, captureChance, rollBlessing } from "./blessings";

describe("daily blessings", () => {
  it("rarer answers bless more often and more strongly", () => {
    for (let i = 1; i < ANSWER_TIERS.length; i++) {
      expect(BLESSING_TABLE[ANSWER_TIERS[i]].chance).toBeGreaterThan(BLESSING_TABLE[ANSWER_TIERS[i - 1]].chance);
      expect(BLESSING_TABLE[ANSWER_TIERS[i]].pct).toBeGreaterThan(BLESSING_TABLE[ANSWER_TIERS[i - 1]].pct);
    }
    expect(rollBlessing("common", () => 0.99)).toBeNull();
    expect(rollBlessing("mythic", () => 0.1)?.pct).toBe(0.35);
  });
  it("keeps the strongest of each kind and expires at the reset", () => {
    let v = addBlessing(null, "2026-12-01", { kind: "might", pct: 0.1 });
    v = addBlessing(v, "2026-12-01", { kind: "might", pct: 0.05 });
    v = addBlessing(v, "2026-12-01", { kind: "vigor", pct: 0.2 });
    expect(blessingsFor(v, "2026-12-01")).toEqual([{ kind: "might", pct: 0.1 }, { kind: "vigor", pct: 0.2 }]);
    expect(blessingsFor(v, "2026-12-02")).toEqual([]);
  });
  it("pets get harder to capture deeper in the campaign, bosses hardest", () => {
    expect(captureChance(1, false)).toBeGreaterThan(captureChance(30, false));
    expect(captureChance(10, true)).toBeLessThan(captureChance(10, false));
    expect(captureChance(50, true)).toBeGreaterThan(0);
  });
});
