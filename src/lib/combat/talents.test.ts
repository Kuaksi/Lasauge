import { describe, expect, it } from "vitest";
import { CLASS_IDS } from "@/lib/character/classes";
import { TALENT_TREES, canSpend, pointsTotal, skillMods, talentBonuses } from "./talents";

describe("ability tree", () => {
  it("has 3 branches × 6 rows for every class, with one ultimate", () => {
    for (const c of CLASS_IDS) {
      expect(TALENT_TREES[c]).toHaveLength(18);
      expect(TALENT_TREES[c].filter((n) => n.effect.kind === "unlock")).toHaveLength(1);
    }
  });
  it("gives level − 1 points", () => {
    expect(pointsTotal(1)).toBe(0);
    expect(pointsTotal(10)).toBe(9);
  });
  it("enforces points, level gates, prerequisites and max rank", () => {
    expect(canSpend("wizard", 1, {}, "wizard-0-0")).toMatch(/No ability points/);
    expect(canSpend("wizard", 3, {}, "wizard-0-0")).toBeNull();
    expect(canSpend("wizard", 6, {}, "wizard-0-1")).toMatch(/above it/);
    expect(canSpend("wizard", 4, { "wizard-0-0": 1 }, "wizard-0-1")).toMatch(/level 5/);
    expect(canSpend("wizard", 10, { "wizard-0-0": 3 }, "wizard-0-0")).toMatch(/maxed/);
  });
  it("turns ranks into stat bonuses and skill mods", () => {
    const ranks = { "warrior-0-0": 2, "warrior-0-1": 3, "warrior-1-3": 2, "warrior-1-5": 1 };
    expect(talentBonuses("warrior", ranks)).toMatchObject({ str: 9, hpPct: 0.1 });
    const { mods, ultimate } = skillMods("warrior", ranks);
    expect(mods[0].dmgPct).toBeCloseTo(0.16);
    expect(ultimate).toBe(true);
  });
});
