/**
 * All tunable game numbers live here. Change values, not code.
 */

export const TIERS = ["common", "uncommon", "rare", "epic", "legendary", "mythic", "lasauge"] as const;
export type Tier = (typeof TIERS)[number];
/** The 6 tiers answers (and pets) can have; LASAUGE! is gear-only. */
export const ANSWER_TIERS = ["common", "uncommon", "rare", "epic", "legendary", "mythic"] as const satisfies readonly Tier[];

export interface TierDef {
  id: Tier;
  label: string;
  /** Rarity share must be strictly below this to reach the tier (checked from rarest down). */
  maxShare: number;
  points: number;
  color: string;
  /** Emoji square used in the share text. */
  square: string;
  /** Short icon/glyph so tier is never conveyed by color alone. */
  glyph: string;
  gearMultiplier: number;
  secondaryStats: number;
}

/** Ordered rarest → most common. */
export const TIER_DEFS: TierDef[] = [
  // Gear-only tier above Mythic: never an answer rarity (maxShare 0). Only 5 LASAUGE! items exist.
  { id: "lasauge", label: "LASAUGE!", maxShare: 0, points: 100, color: "#ffd700", square: "🌟", glyph: "☀", gearMultiplier: 5, secondaryStats: 4 },
  { id: "mythic", label: "Mythic", maxShare: 0.01, points: 100, color: "#ff4d5e", square: "🟥", glyph: "✦", gearMultiplier: 3.8, secondaryStats: 3 },
  { id: "legendary", label: "Legendary", maxShare: 0.03, points: 75, color: "#ff9a2e", square: "🟧", glyph: "★", gearMultiplier: 2.9, secondaryStats: 3 },
  { id: "epic", label: "Epic", maxShare: 0.08, points: 50, color: "#b45cff", square: "🟪", glyph: "◆", gearMultiplier: 2.2, secondaryStats: 2 },
  { id: "rare", label: "Rare", maxShare: 0.15, points: 35, color: "#3f9bff", square: "🟦", glyph: "▲", gearMultiplier: 1.7, secondaryStats: 1 },
  { id: "uncommon", label: "Uncommon", maxShare: 0.3, points: 20, color: "#3fd35c", square: "🟩", glyph: "●", gearMultiplier: 1.3, secondaryStats: 1 },
  { id: "common", label: "Common", maxShare: Infinity, points: 10, color: "#c9c3b6", square: "⬜", glyph: "○", gearMultiplier: 1.0, secondaryStats: 0 },
];

export const TIER_BY_ID: Record<Tier, TierDef> = Object.fromEntries(TIER_DEFS.map((t) => [t.id, t])) as Record<Tier, TierDef>;
export const TIER_RANK: Record<Tier, number> = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, mythic: 5, lasauge: 6 };

export const WRONG_ANSWER = { points: 0, essence: 5, square: "⬛" } as const;

export const TRIVIA = {
  questionsPerDay: 7,
  timerSeconds: 30,
  /** Wrong guesses allowed per question before it locks (you keep guessing until right or out of time). */
  maxTries: 25,
  graceSeconds: 1.5,
  /** Weight of the seed prior in the cold-start blend. */
  priorK: 50,
  /** Moving-average weight of a new day's data when updating seedPopularity nightly. */
  priorLearningRate: 0.2,
  /** Minimum correct answers on a day before it updates the priors. */
  priorMinSamples: 20,
  /** Don't reuse a question within this many days. */
  reuseCooldownDays: 365,
  /** Answers faster than this (ms) with a long answer get logged as suspicious. */
  suspiciousFastMs: 1000,
  suspiciousMinLength: 8,
} as const;

/** Every equipment slot, in display order. */
export const SLOTS = ["weapon", "offhand", "helmet", "chest", "pants", "gloves", "boots", "belt", "cape", "amulet", "ring"] as const;
export type Slot = (typeof SLOTS)[number];
/** The 7 slots the daily trivia questions drop for (order is shuffled per day). */
export const TRIVIA_SLOTS = ["weapon", "helmet", "chest", "pants", "amulet", "gloves", "boots"] as const satisfies readonly Slot[];
export type TriviaSlot = (typeof TRIVIA_SLOTS)[number];
export const SLOT_META: Record<Slot, { label: string; emoji: string; unlockLevel: number }> = {
  weapon: { label: "Weapon", emoji: "⚔", unlockLevel: 1 },
  helmet: { label: "Helmet", emoji: "⛑", unlockLevel: 1 },
  chest: { label: "Chest", emoji: "🛡", unlockLevel: 1 },
  pants: { label: "Pants", emoji: "👖", unlockLevel: 1 },
  amulet: { label: "Amulet", emoji: "📿", unlockLevel: 1 },
  gloves: { label: "Gloves", emoji: "🧤", unlockLevel: 3 },
  boots: { label: "Boots", emoji: "👢", unlockLevel: 5 },
  belt: { label: "Belt", emoji: "🎗", unlockLevel: 8 },
  offhand: { label: "Off-hand", emoji: "🔰", unlockLevel: 10 },
  ring: { label: "Ring", emoji: "💍", unlockLevel: 12 },
  cape: { label: "Cape", emoji: "🧣", unlockLevel: 15 },
};
export function unlockedSlots(level: number): Slot[] {
  return SLOTS.filter((s) => SLOT_META[s].unlockLevel <= level);
}

export const GEAR = {
  bagSize: 30,
  maxUpgrade: 10,
  upgradeStatBonus: 0.06,
  /** Essence cost to go from +n to +n+1. */
  upgradeCost: (current: number, itemLevel: number) => Math.round((10 + itemLevel) * (current + 1) * 1.5),
  salvageValue: { common: 4, uncommon: 8, rare: 15, epic: 30, legendary: 60, mythic: 120 } as Record<Tier, number>,
} as const;

export const PROGRESSION = {
  maxLevel: 60,
  xpToNext: (level: number) => Math.round(100 * Math.pow(level, 1.5)),
  skillUnlockLevels: [5, 10, 20, 30, 40, 50],
} as const;

export const STAMINA = {
  baseAttempts: 10,
  /** +1 attempt per this many daily trivia points. */
  pointsPerBonus: 100,
} as const;

export const STREAK = {
  milestoneEvery: 7,
  milestoneEssence: 100,
  titles: [
    { days: 7, title: "Week Warrior" },
    { days: 14, title: "Fortnight Fiend" },
    { days: 30, title: "Monthly Mythic" },
    { days: 60, title: "Relentless" },
    { days: 100, title: "Centurion" },
    { days: 365, title: "Year of Legends" },
  ],
} as const;

/**
 * Gear drop odds (%) by ANSWER rarity tier. Rarer answers shift the odds upward, but Mythic gear
 * stays super rare: never from Common–Rare answers, and at most 5% even from a one-of-a-kind answer.
 * Each row sums to 100. Columns: common, uncommon, rare, epic, legendary, mythic.
 */
export const DROP_TABLE: Record<Tier, Record<Tier, number>> = {
  common: { common: 80, uncommon: 18, rare: 2, epic: 0, legendary: 0, mythic: 0, lasauge: 0 },
  uncommon: { common: 60, uncommon: 25, rare: 14, epic: 1, legendary: 0, mythic: 0, lasauge: 0 },
  rare: { common: 45, uncommon: 30, rare: 20, epic: 4, legendary: 1, mythic: 0, lasauge: 0 },
  epic: { common: 30, uncommon: 30, rare: 25, epic: 12, legendary: 2.5, mythic: 0.5, lasauge: 0 },
  legendary: { common: 15, uncommon: 20, rare: 30, epic: 22, legendary: 10, mythic: 3, lasauge: 0 },
  // a Mythic answer never gives Common, Uncommon or Rare gear
  mythic: { common: 0, uncommon: 0, rare: 0, epic: 45, legendary: 33, mythic: 22, lasauge: 0 },
  lasauge: { common: 0, uncommon: 0, rare: 0, epic: 45, legendary: 33, mythic: 22, lasauge: 0 },
};

/** The worst gear an answer of this rarity can give (also on bonus questions). */
export const DROP_FLOOR: Partial<Record<Tier, Tier>> = { mythic: "epic", lasauge: "epic" };

/**
 * LASAUGE! is rolled first, separately from the table (as a fraction, not %):
 * 0.000001 % from a Common answer up to 0.01 % from a Mythic answer (×~6.3 per tier).
 */
export const LASAUGE_CHANCE: Record<Tier, number> = {
  common: 1e-8,
  uncommon: 6.3e-8,
  rare: 4e-7,
  epic: 2.5e-6,
  legendary: 1.6e-5,
  mythic: 1e-4,
  lasauge: 1e-4,
};

/** Bonus questions bought with Essence after the daily quest. */
export const BONUS = {
  /** Essence price of the nth bonus question today: base + step × n */
  baseCost: 30,
  costStep: 15,
  /** anything better than Common is this many times less likely than on a daily question */
  lootDivisor: 30,
} as const;

/** Bonus-question drop: same roll, but any non-Common result only sticks 1 time in 30. */
export function rollBonusDropTier(answerTier: Tier, rand: () => number = Math.random): Tier {
  const t = rollDropTier(answerTier, rand);
  const floor = DROP_FLOOR[answerTier] ?? "common";
  return t === floor || rand() < 1 / BONUS.lootDivisor ? t : floor;
}

/** Roll the gear tier that drops for an answer of the given rarity tier. */
export function rollDropTier(answerTier: Tier, rand: () => number = Math.random): Tier {
  if (rand() < LASAUGE_CHANCE[answerTier]) return "lasauge";
  const row = DROP_TABLE[answerTier];
  let r = rand() * 100;
  for (const t of TIERS) {
    r -= row[t];
    if (r < 0) return t;
  }
  return answerTier === "mythic" ? "legendary" : answerTier;
}

/** Find the tier for a rarity share (0..1). */
export function tierForShare(share: number): Tier {
  for (const t of TIER_DEFS) if (share < t.maxShare) return t.id;
  return "common";
}
