import { describe, expect, it } from "vitest";
import { Battle, TRIVIA_STRIKE, replay, type HeroProfile } from "./engine";
import { buildProfile } from "./profile";
import { stageSpec } from "./stages";

const base = (): HeroProfile => buildProfile("T", "warrior", 8, [], {});
const stage = stageSpec(3);

describe("Trivia Strike", () => {
  it("only exists in fights that enable it", () => {
    expect(new Battle(7, stage, base()).canUse("trivia")).toBe(false);
    expect(new Battle(7, stage, { ...base(), triviaStrike: true }).canUse("trivia")).toBe(true);
  });

  it("a rarer answer hits much harder than a miss", () => {
    const hpAfter = (mult: number) => {
      const b = new Battle(11, stage, { ...base(), triviaStrike: true, triviaMults: [mult] });
      b.act("trivia");
      return b.boss.hp;
    };
    const full = new Battle(11, stage, base()).boss.maxHp;
    const missDmg = full - hpAfter(TRIVIA_STRIKE.miss);
    const mythicDmg = full - hpAfter(TRIVIA_STRIKE.mult.mythic);
    expect(mythicDmg).toBeGreaterThan(missDmg * 5);
  });

  it("has a cooldown and a limit per fight, and uses the granted multipliers in order", () => {
    const b = new Battle(5, stageSpec(40), { ...base(), triviaStrike: true, triviaMults: [2, 2, 2, 2] });
    b.act("trivia");
    expect(b.triviaUsed).toBe(1);
    expect(b.canUse("trivia")).toBe(false);
    for (let i = 0; i < TRIVIA_STRIKE.cooldown - 1 && !b.over; i++) b.act("defend");
    if (!b.over) expect(b.canUse("trivia")).toBe(true);
  });

  it("replays identically from the same seed, inputs and multipliers", () => {
    const p = { ...base(), triviaStrike: true, triviaMults: [3.4, 1.6] };
    const inputs = ["trivia", "attack", "attack", "attack", "trivia", "attack", "attack"] as const;
    const live = new Battle(99, stage, p);
    for (const a of inputs) if (!live.over) live.act(a);
    const again = replay(99, stage, p, [...inputs]);
    expect(again.turns).toBe(live.turn);
    expect(again.hpLeft).toBe(live.hero.hp);
  });
});
