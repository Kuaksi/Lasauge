/**
 * The campaign: 5 zones × 10 stages. Stages 1–9 are 1–3 monsters, stage 10 is the zone boss.
 * Enemy strength follows a curve tuned with `pnpm sim` (see BALANCE.md).
 */

export type BossMechanic = "enrage" | "root" | "breath" | "revive" | "weakness";

export interface MonsterDef {
  id: string;
  name: string;
  /** sprite archetype + palette, see scripts/sprites/monsters.ts */
  sprite: string;
  hpMult: number;
  atkMult: number;
  armorMult: number;
  /** ticks between attacks (10 ticks = 1 s) */
  interval: number;
  magic?: boolean;
}

export interface ZoneDef {
  id: number;
  name: string;
  tagline: string;
  bg: string;
  monsters: MonsterDef[];
  boss: MonsterDef & { mechanic: BossMechanic; intro: string };
}

export const ZONES: ZoneDef[] = [
  {
    id: 1,
    name: "Pixel Plains",
    tagline: "Rolling 8-bit meadows where every slime dreams of being a boss.",
    bg: "plains",
    monsters: [
      { id: "slime", name: "Green Slime", sprite: "slime-green", hpMult: 1, atkMult: 0.9, armorMult: 0.6, interval: 16 },
      { id: "rat", name: "Pixel Rat", sprite: "beast-rat", hpMult: 0.8, atkMult: 1.1, armorMult: 0.5, interval: 12 },
      { id: "bee", name: "Bit Bee", sprite: "flyer-bee", hpMult: 0.7, atkMult: 1.2, armorMult: 0.4, interval: 11 },
    ],
    boss: { id: "king-gloop", name: "King Gloop", sprite: "slime-king", hpMult: 5, atkMult: 1.3, armorMult: 0.8, interval: 18, mechanic: "enrage", intro: "The crown wobbles. King Gloop ENRAGES at half health!" },
  },
  {
    id: 2,
    name: "Glitchwood Forest",
    tagline: "Trees that clip through each other and wolves made of static.",
    bg: "forest",
    monsters: [
      { id: "sprite", name: "Glitch Sprite", sprite: "flyer-sprite", hpMult: 0.8, atkMult: 1.2, armorMult: 0.5, interval: 12, magic: true },
      { id: "wolf", name: "Static Wolf", sprite: "beast-wolf", hpMult: 1, atkMult: 1.1, armorMult: 0.8, interval: 13 },
      { id: "treant", name: "Bark Golem", sprite: "golem-bark", hpMult: 1.5, atkMult: 0.9, armorMult: 1.4, interval: 18 },
    ],
    boss: { id: "elder", name: "The Corrupted Elder", sprite: "golem-elder", hpMult: 6, atkMult: 1.2, armorMult: 1.3, interval: 18, mechanic: "root", intro: "Roots erupt! The Elder ROOTS you every few seconds — use your skills while you can." },
  },
  {
    id: 3,
    name: "Lagspike Caverns",
    tagline: "Crystal caves where time stutters and frames drop.",
    bg: "caverns",
    monsters: [
      { id: "bat", name: "Lag Bat", sprite: "flyer-bat", hpMult: 0.7, atkMult: 1.3, armorMult: 0.5, interval: 10 },
      { id: "crab", name: "Crystal Crab", sprite: "golem-crab", hpMult: 1.3, atkMult: 1, armorMult: 1.8, interval: 16 },
      { id: "mole", name: "Stutter Mole", sprite: "beast-mole", hpMult: 1.1, atkMult: 1.1, armorMult: 1, interval: 14 },
    ],
    boss: { id: "lag-wyrm", name: "The Lag Wyrm", sprite: "wyrm-lag", hpMult: 7, atkMult: 1.2, armorMult: 1.2, interval: 17, mechanic: "breath", intro: "It inhales... LAG BREATH incoming! Defend, dodge or interrupt when it charges!" },
  },
  {
    id: 4,
    name: "Respawn Ruins",
    tagline: "An ancient keep where nothing stays dead for long.",
    bg: "ruins",
    monsters: [
      { id: "skeleton", name: "Respawn Skeleton", sprite: "humanoid-skeleton", hpMult: 1, atkMult: 1.15, armorMult: 1, interval: 13 },
      { id: "wraith", name: "Lag Wraith", sprite: "flyer-wraith", hpMult: 0.9, atkMult: 1.3, armorMult: 0.6, interval: 12, magic: true },
      { id: "knight", name: "Ruin Knight", sprite: "humanoid-knight", hpMult: 1.4, atkMult: 1, armorMult: 1.8, interval: 16 },
    ],
    boss: { id: "champion", name: "The Undying Champion", sprite: "humanoid-champion", hpMult: 7.5, atkMult: 1.3, armorMult: 1.5, interval: 16, mechanic: "revive", intro: "The Champion REVIVES once. Save your burst for round two!" },
  },
  {
    id: 5,
    name: "The Final Boss Citadel",
    tagline: "The last castle. Every patch made it stronger.",
    bg: "citadel",
    monsters: [
      { id: "hexmage", name: "Hex Mage", sprite: "humanoid-mage", hpMult: 0.9, atkMult: 1.4, armorMult: 0.7, interval: 14, magic: true },
      { id: "golem", name: "Glitch Golem", sprite: "golem-glitch", hpMult: 1.6, atkMult: 1, armorMult: 1.9, interval: 18 },
      { id: "dread", name: "Dread Knight", sprite: "humanoid-dread", hpMult: 1.3, atkMult: 1.25, armorMult: 1.5, interval: 14 },
    ],
    boss: { id: "lich", name: "Patch Note Lich", sprite: "lich-patch", hpMult: 8.5, atkMult: 1.35, armorMult: 1.4, interval: 15, mechanic: "weakness", intro: "Patch notes! The Lich's WEAKNESS changes every 15 seconds — match it!" },
  },
];

export const STAGES_PER_ZONE = 10;
export const TOTAL_STAGES = ZONES.length * STAGES_PER_ZONE;

import curveData from "./curve.json";

/**
 * Tunable curve. `ref` (in curve.json) is the reference player's attack/HP at the day they are expected to
 * reach each stage (avg 200 trivia points/day, one zone per ~2 weeks), produced by `pnpm sim --fit`.
 *   enemy HP     ≈ hpK  × reference attack   (how many "hero hits" a fight takes)
 *   enemy attack ≈ atkK × reference HP       (what fraction of the hero's HP one hit takes)
 */
export const CURVE = {
  hpK: 16,
  atkK: 0.24,
  armorPerLevel: 6,
  levelPerStage: 0.8,
};
export const REF: { atk: number; hp: number; level: number }[] = (curveData as { ref: { atk: number; hp: number; level: number }[] }).ref;

export interface EnemySpec {
  key: string;
  def: MonsterDef;
  level: number;
  hp: number;
  attack: number;
  armor: number;
  isBoss: boolean;
  mechanic?: BossMechanic;
}

export interface StageSpec {
  id: number;
  zone: ZoneDef;
  index: number; // 1..10 within zone
  name: string;
  isBoss: boolean;
  enemies: EnemySpec[];
  rewards: { xp: number; essence: number; gold: number };
  recommendedPower: number;
}

export function stageSpec(id: number): StageSpec {
  if (!Number.isInteger(id) || id < 1 || id > TOTAL_STAGES) throw new Error(`Bad stage ${id}`);
  const zone = ZONES[Math.floor((id - 1) / STAGES_PER_ZONE)];
  const index = ((id - 1) % STAGES_PER_ZONE) + 1;
  const isBoss = index === STAGES_PER_ZONE;
  const ref = REF[id - 1] ?? { atk: 20 * id, hp: 150 * id, level: id };
  const level = Math.max(1, Math.round(ref.level));
  const hp = ref.atk * CURVE.hpK;
  const atk = ref.hp * CURVE.atkK;
  const armor = 10 + level * CURVE.armorPerLevel;
  // deterministic group composition: 1–3 monsters, more as the zone goes on
  const count = isBoss ? 1 : 1 + Math.min(2, Math.floor((index - 1) / 3));
  const share = (count === 1 ? 1 : count === 2 ? 0.62 : 0.46) * 1.6;
  const bossScale = 0.42;
  const enemies: EnemySpec[] = [];
  for (let i = 0; i < count; i++) {
    const def = isBoss ? zone.boss : zone.monsters[(index + i * 2) % zone.monsters.length];
    enemies.push({
      key: `${def.id}-${i}`,
      def,
      level,
      hp: Math.round(hp * def.hpMult * (isBoss ? bossScale : share)),
      attack: Math.round(atk * def.atkMult * (isBoss ? 0.9 : count === 1 ? 1 : 0.7)),
      armor: Math.round(armor * def.armorMult),
      isBoss,
      mechanic: isBoss ? zone.boss.mechanic : undefined,
    });
  }
  const recommendedPower = Math.round(ref.hp / 6 + ref.atk * 2.2);
  return {
    id,
    zone,
    index,
    name: isBoss ? zone.boss.name : `${zone.name} ${index}`,
    isBoss,
    enemies,
    rewards: {
      xp: Math.round((25 + id * 6) * (isBoss ? 3 : 1)),
      essence: Math.round((6 + id * 1.5) * (isBoss ? 3 : 1)),
      gold: Math.round((10 + id * 4) * (isBoss ? 4 : 1)),
    },
    recommendedPower,
  };
}

/** Gear tier guaranteed on a boss's first clear, by zone. */
export const BOSS_FIRST_CLEAR_TIER = ["rare", "epic", "epic", "legendary", "legendary"] as const;
