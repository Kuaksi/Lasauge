/**
 * Raid balance sim: does a group kill the weekly raid boss around Friday–Saturday?
 *   pnpm raid-sim            (default: 5 players)
 *   pnpm raid-sim --players=8
 * Builds synthetic heroes (mixed classes, levels and gear), sizes the shared HP the same way the server does
 * (src/lib/server/raid.ts → ensureRaid), then plays a week: each player plays a given day with probability
 * `play`, using their 3 raid fights (auto-played with the real engine) and 7 daily answers (trivia strikes).
 * Knobs live in src/lib/raid/config.ts.
 */
import { CLASS_IDS, type ClassId } from "../src/lib/character/classes";
import { Battle, autoPlay } from "../src/lib/combat/engine";
import { buildProfile } from "../src/lib/combat/profile";
import { SLOTS, type Tier } from "../src/lib/game/config";
import { generateItem } from "../src/lib/gear/items";
import { RAID, RAID_BOSSES, RAID_PHASES, TRIVIA_STRIKE, phaseFor } from "../src/lib/raid/config";
import { FIGHT_HP, raidProfile, raidStage, type RaidSetup } from "../src/lib/raid/fight";

let s = 42;
const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const arg = (k: string, d: number) => Number(process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=")[1] ?? d);
const N = arg("players", 5);
const WEEKS = arg("weeks", 40);

const ANSWER_DIST: [Tier | null, number][] = [[null, 0.25], ["common", 0.35], ["uncommon", 0.18], ["rare", 0.12], ["epic", 0.07], ["legendary", 0.02], ["mythic", 0.01]];
function answerTier(): Tier | null {
  let r = rand();
  for (const [t, p] of ANSWER_DIST) if ((r -= p) < 0) return t;
  return null;
}

function hero(cls: ClassId, level: number, tier: Tier, stage: number) {
  const items = SLOTS.map((slot) => ({ ...generateItem({ cls, slot, tier, itemLevel: level, rand }), upgradeLevel: 2 }));
  return { cls, stage, profile: buildProfile("Sim", cls, level, items, {}) };
}

function fight(h: ReturnType<typeof hero>, setup: RaidSetup, seed: number) {
  const stage = raidStage(setup);
  const p = raidProfile(h.profile, setup);
  const run = autoPlay(seed, stage, p);
  const b = new Battle(seed, stage, p);
  for (const a of run.inputs) if (!b.over) b.act(a);
  return Math.max(0, FIGHT_HP - b.boss.hp);
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
for (const play of [0.6, 0.8, 0.95]) {
  const kills: (number | null)[] = [];
  for (let w = 0; w < WEEKS; w++) {
    const boss = RAID_BOSSES[w % RAID_BOSSES.length];
    const heroes = Array.from({ length: N }, (_, i) => {
      const level = 8 + Math.floor(rand() * 18);
      const tier = (["uncommon", "rare", "epic"] as Tier[])[Math.floor(rand() * 3)];
      return hero(CLASS_IDS[i % CLASS_IDS.length], level, tier, Math.min(50, level + Math.floor(rand() * 6)));
    });
    // shared HP exactly as the server sizes it
    const est = heroes.map((h) => [11, 22, 33].reduce((a, seed) => a + fight(h, { bossId: boss.id, phase: 0, buffs: [], tierStage: h.stage }, seed), 0) / 3);
    const ref = est.reduce((a, b) => a + b, 0) / est.length;
    const maxHp = Math.max(RAID.minHp, Math.round(est.reduce((a, b) => a + b, 0) * (RAID.fightsPerDay + RAID.triviaFightsPerDay) * RAID.killDays * RAID.participation));
    let hp = maxHp;
    let killDay: number | null = null;
    for (let day = 0; day < 7 && killDay === null; day++) {
      for (const h of heroes) {
        if (rand() > play) continue;
        for (let k = 0; k < 7; k++) {
          const t = answerTier();
          if (t) hp -= Math.round(ref * TRIVIA_STRIKE[t] * RAID_PHASES[phaseFor(hp, maxHp)].heroDmg);
        }
        for (let f = 0; f < RAID.fightsPerDay; f++) hp -= fight(h, { bossId: boss.id, phase: phaseFor(hp, maxHp), buffs: rand() < 0.5 ? ["totem", "banner"] : [], tierStage: h.stage }, Math.floor(rand() * 2 ** 31));
        if (hp <= 0) break;
      }
      if (hp <= 0) killDay = day;
    }
    kills.push(killDay);
  }
  const hist = DAYS.map((d, i) => `${d} ${kills.filter((k) => k === i).length}`).join(" · ");
  const escaped = kills.filter((k) => k === null).length;
  console.log(`play ${Math.round(play * 100)}% of days (${N} players): ${hist} · escaped ${escaped}/${WEEKS}`);
}
