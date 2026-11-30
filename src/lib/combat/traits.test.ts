import { describe, expect, it } from "vitest";
import { generateItem } from "@/lib/gear/items";
import { SLOTS } from "@/lib/game/config";
import { Battle } from "./engine";
import { buildProfile } from "./profile";
import { stageSpec } from "./stages";
import { CLASS_TRAITS, controlChance } from "./traits";

describe("class traits and effects", () => {
  it("freezes and stuns land less often on higher-level bosses", () => {
    expect(controlChance(1)).toBe(1);
    expect(controlChance(21)).toBeCloseTo(0.5);
    expect(controlChance(41)).toBeLessThan(0.35);
    expect(controlChance(10, true)).toBeLessThan(controlChance(10));
  });
  it("every class has a distinct trait", () => {
    expect(CLASS_TRAITS.warrior.damageTaken).toBeLessThan(1);
    expect(CLASS_TRAITS.wizard.procMult).toBeGreaterThan(1);
    expect(CLASS_TRAITS.rogue.dodge).toBeGreaterThan(0);
    expect(CLASS_TRAITS.hunter.dodge).toBeGreaterThan(0);
    expect(CLASS_TRAITS.shaman.shock).toBeGreaterThan(0);
  });
  it("Frost Nova freezes low bosses far more often than high ones", () => {
    let s = 3;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const freezes = (stage: number) => {
      const level = 30;
      const items = SLOTS.map((slot) => ({ ...generateItem({ cls: "wizard", slot, tier: "epic", itemLevel: level, rand }), upgradeLevel: 0 }));
      const p = buildProfile("T", "wizard", level, items, {});
      let n = 0;
      for (let seed = 1; seed <= 300; seed++) {
        const st = stageSpec(stage);
        const b = new Battle(seed, { ...st, enemies: [{ ...st.enemies[0], hp: 1e9 }] }, p);
        n += b.act("s1").filter((e) => e.t === "banner" && e.text === "❄ Frozen!").length;
      }
      return n;
    };
    const low = freezes(1), high = freezes(49);
    expect(low).toBeGreaterThan(high * 1.5);
  });
  it("warriors get extra HP", () => {
    const w = buildProfile("T", "warrior", 10, [], {});
    const base = 100 + w.stats.totals.sta * 10 + 10 * 15;
    expect(w.stats.hp).toBeGreaterThan(base);
  });
});
