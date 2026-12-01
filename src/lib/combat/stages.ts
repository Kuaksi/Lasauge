/**
 * The campaign: 5 zones × 10 stages, every one a boss fight against a different creature. Stages 1–9 are
 * the zone's 9 creatures (getting tougher), stage 10 is the zone's arch-boss.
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
      { id: "shroom", name: "Shroom Bopper", sprite: "beast-shroom", hpMult: 1.1, atkMult: 0.95, armorMult: 0.7, interval: 15 },
      { id: "frog", name: "Respawn Frog", sprite: "beast-frog", hpMult: 0.9, atkMult: 1.1, armorMult: 0.6, interval: 12 },
      { id: "snail", name: "Ping Snail", sprite: "beast-snail", hpMult: 1.4, atkMult: 0.85, armorMult: 1.6, interval: 18 },
      { id: "chicken", name: "Combo Chicken", sprite: "flyer-chicken", hpMult: 0.75, atkMult: 1.25, armorMult: 0.4, interval: 10 },
      { id: "boar", name: "Tusk Boar", sprite: "beast-boar", hpMult: 1.3, atkMult: 1.15, armorMult: 0.9, interval: 14 },
      { id: "scarecrow", name: "Save-Point Scarecrow", sprite: "humanoid-scarecrow", hpMult: 1.2, atkMult: 1.1, armorMult: 0.8, interval: 14, magic: true },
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
      { id: "spider", name: "Byte Spider", sprite: "beast-spider", hpMult: 0.9, atkMult: 1.25, armorMult: 0.6, interval: 11 },
      { id: "owl", name: "Moss Owl", sprite: "flyer-owl", hpMult: 0.85, atkMult: 1.2, armorMult: 0.6, interval: 12, magic: true },
      { id: "fox", name: "Thorn Fox", sprite: "beast-fox", hpMult: 1, atkMult: 1.2, armorMult: 0.7, interval: 12 },
      { id: "shroomshaman", name: "Shroom Shaman", sprite: "humanoid-shroomshaman", hpMult: 1, atkMult: 1.3, armorMult: 0.7, interval: 14, magic: true },
      { id: "stag", name: "Glitch Stag", sprite: "beast-stag", hpMult: 1.4, atkMult: 1.15, armorMult: 1, interval: 15 },
      { id: "serpent", name: "Vine Serpent", sprite: "beast-serpent", hpMult: 1.2, atkMult: 1.25, armorMult: 0.9, interval: 13 },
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
      { id: "lavaslug", name: "Lava Slug", sprite: "beast-lavaslug", hpMult: 1.3, atkMult: 1.1, armorMult: 1.2, interval: 16, magic: true },
      { id: "beetle", name: "Glow Beetle", sprite: "beast-beetle", hpMult: 1.1, atkMult: 1.1, armorMult: 1.5, interval: 15 },
      { id: "imp", name: "Fire Imp", sprite: "flyer-imp", hpMult: 0.8, atkMult: 1.35, armorMult: 0.5, interval: 11, magic: true },
      { id: "scorpion", name: "Crystal Scorpion", sprite: "beast-scorpion", hpMult: 1.2, atkMult: 1.25, armorMult: 1.4, interval: 14 },
      { id: "troll", name: "Cave Troll", sprite: "humanoid-troll", hpMult: 1.6, atkMult: 1.2, armorMult: 1.1, interval: 17 },
      { id: "geode", name: "Geode Golem", sprite: "golem-geode", hpMult: 1.7, atkMult: 1.05, armorMult: 2, interval: 18 },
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
      { id: "zombie", name: "Respawn Zombie", sprite: "humanoid-zombie", hpMult: 1.3, atkMult: 1.1, armorMult: 0.9, interval: 15 },
      { id: "bonehound", name: "Bone Hound", sprite: "beast-bonehound", hpMult: 1, atkMult: 1.3, armorMult: 0.8, interval: 11 },
      { id: "mummy", name: "Lag Mummy", sprite: "humanoid-mummy", hpMult: 1.4, atkMult: 1.15, armorMult: 1.1, interval: 15, magic: true },
      { id: "gargoyle", name: "Gargoyle", sprite: "flyer-gargoyle", hpMult: 1.3, atkMult: 1.2, armorMult: 1.7, interval: 15 },
      { id: "banshee", name: "Banshee", sprite: "flyer-banshee", hpMult: 0.9, atkMult: 1.4, armorMult: 0.6, interval: 12, magic: true },
      { id: "armor", name: "Cursed Armor", sprite: "golem-armor", hpMult: 1.5, atkMult: 1.2, armorMult: 2, interval: 16 },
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
      { id: "assassin", name: "Shadow Assassin", sprite: "humanoid-assassin", hpMult: 1, atkMult: 1.45, armorMult: 0.8, interval: 11 },
      { id: "hellhound", name: "Hellhound", sprite: "beast-hellhound", hpMult: 1.2, atkMult: 1.35, armorMult: 1, interval: 12, magic: true },
      { id: "voideye", name: "Void Eye", sprite: "flyer-voideye", hpMult: 1, atkMult: 1.4, armorMult: 0.8, interval: 13, magic: true },
      { id: "clockwork", name: "Clockwork Sentinel", sprite: "golem-clockwork", hpMult: 1.6, atkMult: 1.2, armorMult: 2.1, interval: 17 },
      { id: "fallen", name: "Fallen Angel", sprite: "flyer-fallen", hpMult: 1.2, atkMult: 1.45, armorMult: 1.1, interval: 13, magic: true },
      { id: "minotaur", name: "Minotaur", sprite: "humanoid-minotaur", hpMult: 1.7, atkMult: 1.35, armorMult: 1.4, interval: 16 },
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
  hpK: 17.5,
  atkK: 0.26,
  armorPerLevel: 6,
  levelPerStage: 0.8,
};
/** New-player easing: the first bosses are softer so day 1 always ends with a win (stage 1, 2, 3). */
export const EARLY_EASE = [0.7, 0.82, 0.92];
/** Difficulty ramp on top of the fitted curve: every stage is a bit tougher than the last (×1.6 by stage 50). */
export const RAMP_PER_STAGE = 0.02;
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
  /** fight ends after this many turns (raid fights); default MAX_TURNS */
  turnLimit?: number;
}

export function stageSpec(id: number): StageSpec {
  if (!Number.isInteger(id) || id < 1 || id > TOTAL_STAGES) throw new Error(`Bad stage ${id}`);
  const zone = ZONES[Math.floor((id - 1) / STAGES_PER_ZONE)];
  const index = ((id - 1) % STAGES_PER_ZONE) + 1;
  const isBoss = index === STAGES_PER_ZONE;
  const ref = REF[id - 1] ?? { atk: 20 * id, hp: 150 * id, level: id };
  const level = Math.max(1, Math.round(ref.level));
  const ease = (EARLY_EASE[id - 1] ?? 1) * (1 + RAMP_PER_STAGE * Math.max(0, id - 4));
  const hp = ref.atk * CURVE.hpK * ease;
  const atk = ref.hp * CURVE.atkK * ease;
  const armor = 10 + level * CURVE.armorPerLevel;
  // Every fight is a single boss. Stages 1–9: the zone's creatures as elite bosses that return stronger
  // (rank 0/1/2 → "", "Elder ", "Ancient "); stage 10: the zone's arch-boss with its signature mechanic.
  const rank = isBoss ? 0 : Math.floor((index - 1) / 3);
  // every stage is a different creature (9 per zone); later ones in a zone are tougher (rank 0/1/2)
  const def = isBoss ? zone.boss : zone.monsters[(index - 1) % zone.monsters.length];
  const title = def.name;
  const enemies: EnemySpec[] = [
    {
      key: `${def.id}-0`,
      def: isBoss ? def : { ...def, name: title },
      level,
      hp: Math.round(hp * (isBoss ? def.hpMult * 0.42 : def.hpMult * 1.6 * (1 + rank * 0.12))),
      attack: Math.round(atk * def.atkMult * (isBoss ? 0.9 : 1)),
      armor: Math.round(armor * def.armorMult),
      isBoss: true,
      mechanic: isBoss ? zone.boss.mechanic : rank === 2 ? "enrage" : undefined,
    },
  ];
  const recommendedPower = Math.round(ref.hp / 6 + ref.atk * 2.2);
  return {
    id,
    zone,
    index,
    name: enemies[0].def.name,
    isBoss,
    enemies,
    rewards: {
      xp: Math.round((30 + id * 7) * (isBoss ? 3 : 1)),
      essence: Math.round((6 + id * 1.5) * (isBoss ? 3 : 1)),
      gold: Math.round((10 + id * 4) * (isBoss ? 4 : 1)),
    },
    recommendedPower,
  };
}

/** Gear tier guaranteed on a boss's first clear, by zone. */
export const BOSS_FIRST_CLEAR_TIER = ["rare", "epic", "epic", "legendary", "legendary"] as const;
