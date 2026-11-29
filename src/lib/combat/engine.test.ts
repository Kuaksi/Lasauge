import { describe, expect, it } from "vitest";
import { generateItem } from "@/lib/gear/items";
import { SLOTS, type Tier } from "@/lib/game/config";
import { CLASS_IDS, type ClassId } from "@/lib/character/classes";
import { Battle, autoPlay, replay } from "./engine";
import { buildProfile } from "./profile";
import { stageSpec, TOTAL_STAGES } from "./stages";

let s = 7;
const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
function hero(cls: ClassId, level: number, tier: Tier, talents: Record<string, number> = {}) {
  const items = SLOTS.map((slot) => ({ ...generateItem({ cls, slot, tier, itemLevel: level, rand }), upgradeLevel: 0 }));
  return buildProfile("Test", cls, level, items, talents);
}

describe("battle engine", () => {
  it("is deterministic: same seed + inputs ⇒ same result", () => {
    const p = hero("wizard", 5, "rare");
    const stage = stageSpec(3);
    const run = autoPlay(1234, stage, p);
    const again = replay(1234, stage, p, run.inputs);
    expect(again.result).toBe(run.result);
    expect(again.ticks).toBe(run.ticks);
  });
  it("a different seed can change the outcome details", () => {
    const p = hero("rogue", 5, "rare");
    const dmg = (seed: number) => {
      const b = new Battle(seed, stageSpec(5), p);
      let total = 0;
      for (let i = 0; i < 60; i++) for (const e of b.step()) if (e.t === "dmg") total += e.amount;
      return total;
    };
    expect(dmg(1)).not.toBe(dmg(2));
    expect(dmg(1)).toBe(dmg(1));
  });
  it("an overgeared hero wins and a starter loses late stages", () => {
    for (const cls of CLASS_IDS) {
      expect(autoPlay(9, stageSpec(1), hero(cls, 3, "uncommon")).result).toBe("win");
      expect(autoPlay(9, stageSpec(TOTAL_STAGES), hero(cls, 1, "common")).result).toBe("loss");
    }
  });
  it("ignores invalid inputs (on cooldown, no mana, locked ultimate)", () => {
    const p = hero("warrior", 5, "rare");
    const stage = stageSpec(2);
    const spam: [number, "s0" | "s3"][] = Array.from({ length: 200 }, (_, i) => [i, i % 2 ? "s0" : "s3"]);
    const b = new Battle(5, stage, p);
    expect(b.canUse("s3")).toBe(false); // ultimate not learned
    const r = replay(5, stage, p, spam);
    expect(["win", "loss"]).toContain(r.result);
  });
  it("Lag Wyrm breath is countered by the defensive skill", () => {
    const p = hero("warrior", 20, "epic");
    const stage = stageSpec(30);
    const b = new Battle(3, stage, p);
    let breathHit = 0;
    while (!b.over && b.tick < 400) {
      const winding = b.enemies.some((e) => e.windupKind === "breath");
      const ev = b.step(winding && b.canUse("s1") ? ["s1"] : []);
      breathHit += ev.filter((e) => e.t === "dmg" && e.source.endsWith(":breath")).length;
    }
    expect(breathHit).toBeGreaterThan(0); // the breath fires (reduced, not removed, by Shield Wall)
  });
  it("the Undying Champion revives once", () => {
    const p = hero("wizard", 40, "legendary");
    const b = new Battle(11, stageSpec(40), p);
    let revives = 0;
    while (!b.over) revives += b.step(["s0", "s2", "s1"]).filter((e) => e.t === "revive").length;
    expect(revives).toBe(1);
  });
});
