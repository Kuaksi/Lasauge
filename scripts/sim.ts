/**
 * Balance simulation: 60 days of a daily player at different average trivia scores.
 *   pnpm sim            run the progression report with the current CURVE
 *   pnpm sim --fit      suggest CURVE constants from the reference player (avg 200 points)
 *
 * Each simulated day: 5 trivia drops (answer tiers drawn to match the average score, gear tier rolled
 * from DROP_TABLE), XP, upgrades with Essence, ability points, then the day's stamina of battles using the
 * engine's autoPlay policy (push the next stage; on a loss, farm the last cleared stage).
 */
import fs from "node:fs";
import path from "node:path";
import { CLASS_IDS, type ClassId } from "../src/lib/character/classes";
import { autoPlay } from "../src/lib/combat/engine";
import { buildProfile } from "../src/lib/combat/profile";
import { BOSS_FIRST_CLEAR_TIER, CURVE, REF, TOTAL_STAGES, stageSpec } from "../src/lib/combat/stages";
import { TALENT_TREES, canSpend, learnedAbilities, type TalentRanks } from "../src/lib/combat/talents";
import { ABILITIES } from "../src/lib/combat/abilities";
import { PET_BY_ID, petPower } from "../src/lib/game/pets";
import { addBlessing, blessingsFor, captureChance, rollBlessing } from "../src/lib/game/blessings";
import { GEAR, PROGRESSION, SLOTS, STAMINA, TIERS, TRIVIA_SLOTS, TIER_BY_ID, rollDropTier, unlockedSlots, type Slot, type Tier } from "../src/lib/game/config";
import { generateItem, powerScore, type GeneratedItem } from "../src/lib/gear/items";

type Item = GeneratedItem & { upgradeLevel: number };

function rngFrom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Answer-tier distribution for a "skill" in [0,1]: higher skill = rarer answers, fewer wrong. */
function answerDist(skill: number): [Tier | null, number][] {
  const w = (base: number, slope: number) => Math.max(0.001, base + slope * skill);
  const raw: [Tier | null, number][] = [
    // players keep guessing until right, so only skips/timeouts are misses
    [null, w(0.12, -0.1)],
    ["common", w(0.5, -0.4)],
    ["uncommon", w(0.12, 0.05)],
    ["rare", w(0.05, 0.12)],
    ["epic", w(0.02, 0.15)],
    ["legendary", w(0.008, 0.1)],
    ["mythic", w(0.002, 0.05)],
  ];
  const sum = raw.reduce((a, [, p]) => a + p, 0);
  return raw.map(([t, p]) => [t, p / sum]);
}
const meanScore = (skill: number) => TRIVIA_SLOTS.length * answerDist(skill).reduce((a, [t, p]) => a + p * (t ? TIER_BY_ID[t].points : 0), 0);
function skillFor(avg: number) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (meanScore(mid) < avg) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

function simulate(cls: ClassId, avgScore: number, days: number, seed: number) {
  const rand = rngFrom(seed);
  const dist = answerDist(skillFor(avgScore));
  let level = 1, xp = 0, essence = 0;
  let highest = 0;
  const talents: TalentRanks = {};
  const equipped = new Map<Slot, Item>();
  for (const slot of TRIVIA_SLOTS) equipped.set(slot, { ...generateItem({ cls, slot, tier: "common", itemLevel: 1, starter: true, rand }), upgradeLevel: 0 });
  const timeline: { day: number; level: number; stage: number; power: number; attack: number; hp: number }[] = [];

  const gainXp = (n: number) => {
    xp += n;
    while (level < PROGRESSION.maxLevel && xp >= PROGRESSION.xpToNext(level)) {
      xp -= PROGRESSION.xpToNext(level);
      level++;
    }
  };
  const offer = (it: Item) => {
    if (!unlockedSlots(level).includes(it.slot)) return void (essence += GEAR.salvageValue[it.tier]);
    const cur = equipped.get(it.slot);
    if (!cur || powerScore(it, cls) > powerScore(cur, cls)) {
      if (cur) essence += GEAR.salvageValue[cur.tier];
      equipped.set(it.slot, it);
    } else essence += GEAR.salvageValue[it.tier];
  };
  const MAIN_SPEC: Record<ClassId, string> = { wizard: "fire", rogue: "assassin", warrior: "arms", shaman: "storm", hunter: "marksman" };
  const captured = new Set<string>();
  // loadout: the counter ability + the 3 strongest learned abilities (capstone > spec abilities > base)
  const loadout = () => {
    const learned = learnedAbilities(cls, talents).map((id) => ABILITIES[id]);
    const rank = { capstone: 0, b: 1, a: 2, base: 3 } as const;
    const counter = learned.find((a) => a.counter);
    const rest = learned.filter((a) => a !== counter).sort((a, b) => rank[a.tier] - rank[b.tier]);
    return [...(counter ? [counter] : []), ...rest].slice(0, 4).map((a) => a.id);
  };
  const party = () => [...captured].sort((a, b) => petPower(PET_BY_ID[b]).strike - petPower(PET_BY_ID[a]).strike).slice(0, cls === "hunter" ? 2 : 3);
  let blessings: unknown = null;
  let simDay = "";
  const profile = () => buildProfile("Sim", cls, level, [...equipped.values()], talents, { party: party(), loadout: loadout(), blessings: blessingsFor(blessings, simDay) });

  for (let day = 1; day <= days; day++) {
    let points = 0;
    simDay = `d${day}`;
    for (const slot of TRIVIA_SLOTS) {
      let r = rand();
      let tier: Tier | null = null;
      for (const [t, p] of dist) if ((r -= p) < 0) { tier = t; break; }
      if (!tier) { essence += 5; continue; }
      points += TIER_BY_ID[tier].points;
      const bl = rollBlessing(tier, rand);
      if (bl) blessings = addBlessing(blessings, simDay, bl);
      offer({ ...generateItem({ cls, slot, tier: rollDropTier(tier, rand), itemLevel: level, rand }), upgradeLevel: 0 });
    }
    gainXp(points);
    // spend talent points: main spec toward its abilities, then notables, closest to the center first
    const typeRank = { capstone: 0, ability: 1, notable: 2, minor: 3 } as const;
    for (let guard = 0; guard < 80; guard++) {
      const node = TALENT_TREES[cls]
        .filter((n) => !canSpend(cls, level, talents, n.id))
        .sort((a, b) => Number(a.spec !== MAIN_SPEC[cls]) - Number(b.spec !== MAIN_SPEC[cls]) || a.r - b.r || typeRank[a.type] - typeRank[b.type])[0];
      if (!node) break;
      talents[node.id] = 1;
    }
    // upgrades: cheapest first
    for (let guard = 0; guard < 50; guard++) {
      const cand = [...equipped.values()].filter((i) => i.upgradeLevel < GEAR.maxUpgrade).sort((a, b) => GEAR.upgradeCost(a.upgradeLevel, a.itemLevel) - GEAR.upgradeCost(b.upgradeLevel, b.itemLevel))[0];
      if (!cand || essence < GEAR.upgradeCost(cand.upgradeLevel, cand.itemLevel)) break;
      essence -= GEAR.upgradeCost(cand.upgradeLevel, cand.itemLevel);
      cand.upgradeLevel++;
    }
    // battles
    let halves = (STAMINA.baseAttempts + Math.floor(points / STAMINA.pointsPerBonus)) * 2;
    while (halves >= 2 && highest < TOTAL_STAGES) {
      const target = highest + 1;
      const stage = stageSpec(target);
      const res = autoPlay(Math.floor(rand() * 2 ** 31), stage, profile());
      if (res.result === "win") {
        halves -= 2;
        gainXp(stage.rewards.xp);
        essence += stage.rewards.essence;
        if (stage.isBoss) offer({ ...generateItem({ cls, slot: SLOTS[Math.floor(rand() * SLOTS.length)], tier: BOSS_FIRST_CLEAR_TIER[stage.zone.id - 1], itemLevel: level, rand }), upgradeLevel: 0 });
        else if (rand() < 0.25) {
          const slots = unlockedSlots(level);
          offer({ ...generateItem({ cls, slot: slots[Math.floor(rand() * slots.length)], tier: TIERS[Math.min(4, Math.floor(rand() * (1 + stage.zone.id)))], itemLevel: level, rand }), upgradeLevel: 0 });
        }
        highest = target;
        if (rand() < captureChance(stage.id, stage.isBoss)) captured.add(stage.enemies[0].def.id);
      } else {
        halves -= 1;
        // farm the last cleared stage with what's left
        while (halves >= 2 && highest > 0) {
          const farm = stageSpec(highest);
          halves -= 2;
          gainXp(Math.round(farm.rewards.xp * 0.5));
          essence += Math.round(farm.rewards.essence * 0.5);
        }
      }
    }
    const pr = profile();
    timeline.push({ day, level, stage: highest, power: pr.stats.power, attack: pr.stats.attack, hp: pr.stats.hp });
  }
  return timeline;
}

const days = 60;
for (const a of process.argv) {
  const m = a.match(/^--(hpK|atkK)=(.+)$/);
  if (m) (CURVE as Record<string, number>)[m[1]] = Number(m[2]);
}
if (process.argv.includes("--fit")) {
  // Fixed-point iteration: hero strength by day (from the current curve) → enemy table → repeat.
  const FIT_DAYS = 75;
  for (let iter = 0; iter < 5; iter++) {
    const runs = CLASS_IDS.flatMap((c) => [simulate(c, 200, FIT_DAYS, 99), simulate(c, 200, FIT_DAYS, 1234)]);
    const at = (d: number) => {
      const xs = runs.map((t) => t[Math.min(FIT_DAYS, Math.max(1, Math.round(d))) - 1]);
      const mean = (k: "attack" | "hp" | "level") => xs.reduce((a, x) => a + x[k], 0) / xs.length;
      return { atk: Math.round(mean("attack")), hp: Math.round(mean("hp")), level: Math.round(mean("level") * 10) / 10 };
    };
    // Stage n is expected around day 1 + 1.25·(n−1): boss 1 on day 1, boss 2 by day 2–3, ≈ 11 stages per 2 weeks.
    const refTable = Array.from({ length: TOTAL_STAGES }, (_, i) => at(1 + 1.25 * i));
    REF.splice(0, REF.length, ...refTable);
    const d14 = runs.reduce((a, t) => a + t[13].stage, 0) / runs.length;
    const d28 = runs.reduce((a, t) => a + t[27].stage, 0) / runs.length;
    console.log(`iteration ${iter + 1}: avg stage day14=${d14.toFixed(1)} day28=${d28.toFixed(1)}`);
  }
  fs.writeFileSync(path.resolve(__dirname, "../src/lib/combat/curve.json"), JSON.stringify({ note: "generated by pnpm sim --fit; reference player at the day each stage is expected", ref: REF }, null, 1) + "\n");
  console.log("wrote src/lib/combat/curve.json");
  process.exit(0);
}

console.log(`CURVE = ${JSON.stringify(CURVE)}\n`);
if (process.argv.includes("--early")) {
  // First week, day by day: highest stage cleared at the end of each day (avg over classes and seeds).
  console.log("avg pts   d1   d2   d3   d4   d5   d6   d7");
  for (const avg of [90, 200, 350]) {
    const runs = CLASS_IDS.flatMap((c) => [1, 2, 3, 4].map((k) => simulate(c, avg, 7, 1000 * k + avg)));
    const at = (d: number) => (runs.reduce((a, t) => a + t[d - 1].stage, 0) / runs.length).toFixed(1).padStart(5);
    console.log(`${String(avg).padStart(7)} ${[1, 2, 3, 4, 5, 6, 7].map(at).join("")}`);
  }
  process.exit(0);
}
console.log("avg  class     d7  d14  d28  d42  d60   (highest stage cleared; Lv at d60)");
const summary: Record<number, number[]> = {};
for (const avg of [100, 200, 300]) {
  for (const cls of CLASS_IDS) {
    const t = simulate(cls, avg, days, 7 + avg);
    const s = (d: number) => String(t[d - 1].stage).padStart(4);
    console.log(`${String(avg).padStart(3)}  ${cls.padEnd(8)} ${s(7)} ${s(14)} ${s(28)} ${s(42)} ${s(60)}   Lv ${t[days - 1].level}`);
    (summary[avg] ??= []).push(t[13].stage, t[27].stage);
  }
}
const ref = summary[200];
const d14 = ref.filter((_, i) => i % 2 === 0), d28 = ref.filter((_, i) => i % 2 === 1);
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
console.log(`\nTarget (avg 200): ~10 stages by day 14, ~20 by day 28. Got ${avg(d14).toFixed(1)} and ${avg(d28).toFixed(1)}.`);
