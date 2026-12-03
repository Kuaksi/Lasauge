import { describe, expect, it } from "vitest";
import { RAID_BOSSES, SUPPORT, bossForWeek, lootTier, phaseFor } from "./config";
import { raidProfile, raidStage } from "./fight";
import { buildProfile } from "@/lib/combat/profile";

describe("raid config", () => {
  it("rotates through at least 4 bosses weekly", () => {
    expect(RAID_BOSSES.length).toBeGreaterThanOrEqual(4);
    const ids = ["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21"].map((w) => bossForWeek(w).id);
    expect(new Set(ids).size).toBe(4);
    expect(bossForWeek("2026-12-28").id).toBe(ids[0]);
  });
  it("phases change at 75%, 50% and 25% HP", () => {
    expect([100, 75, 74, 50, 49, 25, 24, 0].map((h) => phaseFor(h, 100))).toEqual([0, 1, 1, 2, 2, 3, 3, 3]);
  });
  it("earlier kills give better loot", () => {
    expect(lootTier(4)).toBe("epic");
    expect(lootTier(6)).toBe("rare");
    expect(["epic", "legendary"]).toContain(lootTier(0));
  });
  it("every class has a distinct support skill, applied to raid fights", () => {
    expect(new Set(Object.values(SUPPORT).map((s) => s.kind)).size).toBe(5);
    const p = buildProfile("T", "warrior", 10, [], {});
    const setup = { bossId: "mimic", phase: 0, buffs: [], tierStage: 5 };
    const buffed = { ...setup, buffs: ["totem", "expose", "banner"] as ("totem" | "expose" | "banner")[] };
    expect(raidProfile(p, buffed).stats.attack).toBeGreaterThan(raidProfile(p, setup).stats.attack);
    expect(raidProfile(p, buffed).stats.critChance).toBeGreaterThan(p.stats.critChance);
    expect(raidStage(buffed).enemies[0].attack).toBeLessThan(raidStage(setup).enemies[0].attack);
    expect(raidStage(setup).turnLimit).toBe(15);
    expect(raidStage({ ...setup, turnLimit: 25 }).turnLimit).toBe(25);
  });
});
