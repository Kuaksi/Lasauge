import { describe, expect, it } from "vitest";
import { CLASS_IDS } from "@/lib/character/classes";
import { ABILITIES, SPECS } from "./abilities";
import { TALENT_TREES, canSpend, learnedAbilities, parseTalents, pointsTotal, resolveLoadout, specBonuses, talentBonuses } from "./talents";

describe("radial talent tree", () => {
  it("has 5 specs × 16 nodes per class, each spec unlocking 3 abilities", () => {
    for (const c of CLASS_IDS) {
      expect(SPECS[c]).toHaveLength(5);
      expect(TALENT_TREES[c]).toHaveLength(80);
      for (const s of SPECS[c]) expect(TALENT_TREES[c].filter((n) => n.spec === s.id && n.effect.kind === "ability")).toHaveLength(3);
    }
    expect(Object.keys(ABILITIES)).toHaveLength(5 * 18);
  });
  it("gives 1 point per level, starting at level 1", () => {
    expect(pointsTotal(1)).toBe(1);
    expect(pointsTotal(10)).toBe(10);
  });
  it("only allows nodes linked to something learned (or the center)", () => {
    expect(canSpend("wizard", 1, {}, "wizard:fire:0")).toBeNull();
    expect(canSpend("wizard", 5, {}, "wizard:fire:1")).toMatch(/connected/);
    expect(canSpend("wizard", 1, { "wizard:fire:0": 1 }, "wizard:fire:1")).toMatch(/No points/);
    expect(canSpend("wizard", 5, { "wizard:fire:0": 1 }, "wizard:fire:1")).toBeNull();
    expect(canSpend("wizard", 5, { "wizard:fire:0": 1 }, "wizard:fire:0")).toMatch(/Already/);
    expect(canSpend("wizard", 5, {}, "rogue:venom:0")).toMatch(/Unknown/);
  });
  it("gates capstones by level", () => {
    const path = ["0", "1", "6", "7", "9", "12", "14"].map((n) => `wizard:frost:${n}`);
    const ranks = Object.fromEntries(path.map((id) => [id, 1]));
    expect(canSpend("wizard", 9, ranks, "wizard:frost:15")).toMatch(/level 10/);
    expect(canSpend("wizard", 10, ranks, "wizard:frost:15")).toBeNull();
  });
  it("turns learned nodes into stats, spec damage and abilities", () => {
    const ranks = { "wizard:fire:0": 1, "wizard:fire:1": 1, "wizard:fire:2": 1, "wizard:fire:4": 1 };
    expect(talentBonuses("wizard", ranks)).toMatchObject({ int: 3, crit: 2 });
    expect(specBonuses("wizard", ranks).fire).toBeCloseTo(0.15);
    expect(learnedAbilities("wizard", ranks)).toEqual(["fireball", "frost-nova", "arcane-barrage", "scorch"]);
    expect(resolveLoadout("wizard", ranks, null)).toEqual(["fireball", "frost-nova", "arcane-barrage", "scorch"]);
    expect(resolveLoadout("wizard", ranks, ["scorch", "meteor", "fireball"])).toEqual(["scorch", "fireball"]);
  });
  it("drops old-format talents (refunding the points)", () => {
    expect(parseTalents({ "wizard-0-0": 3, "wizard:fire:0": 1 })).toEqual({ "wizard:fire:0": 1 });
  });
});
