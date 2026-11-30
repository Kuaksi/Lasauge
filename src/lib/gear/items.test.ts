import { LASAUGE_BY_ID, UNIQUE_BY_ID } from "./uniques";
import { describe, expect, it } from "vitest";
import { SLOTS, TIERS } from "@/lib/game/config";
import { effectiveStats, generateItem, mainBudget, namePoolFor, powerScore } from "./items";

const seeded = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

describe("item generation", () => {
  it("scales the main stat budget by tier and item level", () => {
    expect(mainBudget("common", 1)).toBeCloseTo(9);
    expect(mainBudget("mythic", 10)).toBeCloseTo(3.8 * 36);
    expect(mainBudget("rare", 30)).toBeGreaterThan(mainBudget("rare", 10) * 2.5);
  });
  it("makes Mythic uniques with their own name and effect, and set pieces at rare+", () => {
    const u = generateItem({ cls: "warrior", slot: "weapon", tier: "mythic", itemLevel: 10, rand: seeded(5), unique: UNIQUE_BY_ID["evils-bane"] });
    expect(u.name).toBe("Blade of Evil's Bane");
    expect(u.uniqueId).toBe("evils-bane");
    expect(u.uniqueEffect).toBe("Cleave hits twice");
    let sets = 0;
    for (let i = 0; i < 200; i++) if (generateItem({ cls: "rogue", slot: "chest", tier: "epic", itemLevel: 5, rand: seeded(100 + i) }).setId) sets++;
    expect(sets).toBeGreaterThan(50);
    expect(generateItem({ cls: "rogue", slot: "chest", tier: "common", itemLevel: 5, rand: seeded(3) }).setId).toBeNull();
  });
  it("gives weapons attack and armor slots armor", () => {
    const w = generateItem({ cls: "warrior", slot: "weapon", tier: "rare", itemLevel: 5, rand: seeded(1) });
    expect(w.stats.attack).toBeGreaterThan(0);
    expect(w.stats.str).toBeGreaterThan(0);
    const c = generateItem({ cls: "wizard", slot: "chest", tier: "rare", itemLevel: 5, rand: seeded(2) });
    expect(c.stats.armor).toBeGreaterThan(0);
    expect(c.stats.int).toBeGreaterThan(0);
  });
  it("only mythics roll unique effects; higher tiers are stronger", () => {
    let prev = 0;
    for (const tier of TIERS) {
      const it = generateItem({ cls: "rogue", slot: "amulet", tier, itemLevel: 10, rand: seeded(7) });
      if (tier !== "mythic") expect(it.uniqueEffect).toBeNull();
      else expect(it.uniqueEffect).toBeTruthy();
      const score = powerScore({ ...it, upgradeLevel: 0 }, "rogue");
      expect(score).toBeGreaterThan(prev);
      prev = score;
    }
  });
  it("applies +6% per upgrade level", () => {
    const it = { slot: "weapon", tier: "common", itemLevel: 1, upgradeLevel: 5, stats: { attack: 100 } };
    expect(effectiveStats(it).attack).toBe(130);
  });
  it("takes names from the curated gear list", () => {
    const it = generateItem({ cls: "hunter", slot: "helmet", tier: "mythic", itemLevel: 3, rand: seeded(3) });
    expect(namePoolFor("helmet", "mythic")).toContain(it.name);
    for (const slot of SLOTS) for (const tier of TIERS) if (tier !== "lasauge") expect(namePoolFor(slot, tier).length).toBeGreaterThan(0);
  });
  it("makes LASAUGE! items cosmetic only (no stats, no effect)", () => {
    const it = generateItem({ cls: "warrior", slot: "helmet", tier: "lasauge", itemLevel: 30, unique: LASAUGE_BY_ID["ph-burger-hat"] });
    expect(it.tier).toBe("lasauge");
    expect(it.stats).toEqual({});
    expect(it.uniqueEffect).toBeNull();
    expect(it.uniqueId).toBeNull();
    expect(it.baseType).toBe("ph-burger-hat");
    expect(generateItem({ cls: "hunter", slot: "weapon", tier: "common", itemLevel: 1, starter: true }).name).toBe("Recruit's Bow");
  });
});
