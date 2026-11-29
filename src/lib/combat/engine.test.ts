import { describe, expect, it } from "vitest";
import { generateItem } from "@/lib/gear/items";
import { SLOTS, type Tier } from "@/lib/game/config";
import { CLASS_IDS, type ClassId } from "@/lib/character/classes";
import { Battle, MAX_TURNS, autoPlay, replay } from "./engine";
import { buildProfile } from "./profile";
import { stageSpec, TOTAL_STAGES } from "./stages";

let s = 7;
const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
function hero(cls: ClassId, level: number, tier: Tier, talents: Record<string, number> = {}) {
  const items = SLOTS.map((slot) => ({ ...generateItem({ cls, slot, tier, itemLevel: level, rand }), upgradeLevel: 0 }));
  return buildProfile("Test", cls, level, items, talents);
}

describe("turn-based battle engine", () => {
  it("is deterministic: same seed + actions ⇒ same result", () => {
    const p = hero("wizard", 5, "rare");
    const stage = stageSpec(3);
    const run = autoPlay(1234, stage, p);
    const again = replay(1234, stage, p, run.inputs);
    expect(again.result).toBe(run.result);
    expect(again.turns).toBe(run.turns);
  });
  it("different seeds roll different damage", () => {
    const p = hero("rogue", 5, "rare");
    const dmg = (seed: number) => new Battle(seed, stageSpec(5), p).act("attack").filter((e) => e.t === "dmg" && e.target === "boss").reduce((a, e) => a + (e.t === "dmg" ? e.amount : 0), 0);
    expect(dmg(1)).toBe(dmg(1));
    expect([dmg(1), dmg(2), dmg(3)].some((d) => d !== dmg(1))).toBe(true);
  });
  it("an overgeared hero wins and a starter loses late bosses", () => {
    for (const cls of CLASS_IDS) {
      expect(autoPlay(9, stageSpec(1), hero(cls, 4, "uncommon")).result).toBe("win");
      expect(autoPlay(9, stageSpec(TOTAL_STAGES), hero(cls, 1, "common")).result).toBe("loss");
    }
  });
  it("turns unusable choices into a basic attack (locked ultimate, cooldown, no mana)", () => {
    const b = new Battle(5, stageSpec(2), hero("warrior", 5, "rare"));
    expect(b.canUse("s3")).toBe(false);
    const ev = b.act("s3");
    expect(ev.some((e) => e.t === "action" && e.action === "attack")).toBe(true);
    b.act("s0");
    expect(b.canUse("s0")).toBe(false); // on cooldown
  });
  it("telegraphs a charge one turn ahead; Defend greatly reduces it", () => {
    const p = hero("warrior", 25, "epic");
    const charged = (defend: boolean) => {
      const b = new Battle(3, stageSpec(30), p);
      for (let i = 0; i < 20 && !b.over; i++) {
        const ev = b.act(b.boss.charging && defend ? "defend" : "attack");
        const hit = ev.find((e) => e.t === "dmg" && e.target === "hero" && e.source === "breath");
        if (hit && hit.t === "dmg") return hit.amount;
      }
      return -1;
    };
    const open = charged(false), guarded = charged(true);
    expect(open).toBeGreaterThan(0);
    expect(guarded).toBeGreaterThan(0);
    expect(guarded).toBeLessThan(open * 0.5);
  });
  it("the Undying Champion revives once", () => {
    const b = new Battle(11, stageSpec(40), hero("wizard", 40, "legendary"));
    let revives = 0;
    while (!b.over) revives += b.act("attack").filter((e) => e.t === "revive").length;
    expect(revives).toBe(1);
  });
  it("an unfinished action log counts as a loss and fights end by the turn limit", () => {
    const p = hero("hunter", 5, "rare");
    expect(replay(1, stageSpec(10), p, ["attack"]).result).toBe("loss");
    const b = new Battle(1, stageSpec(1), p);
    let n = 0;
    while (!b.over) { b.act("defend"); n++; }
    expect(n).toBeLessThanOrEqual(MAX_TURNS + 1);
  });
});
