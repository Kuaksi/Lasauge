/**
 * Playable races. Each gives a different combat bonus (applied in combat/profile.ts) and has its own skin
 * colors (indices into SKIN_TONES). Race art (ears, tusks, beards…) is an overlay layer: hero/race-<id>.png.
 */
export const RACE_IDS = ["human", "elf", "dwarf", "orc", "gnome", "goblin", "undead", "halfling"] as const;
export type RaceId = (typeof RACE_IDS)[number];

export interface RaceBonus {
  hpPct?: number;
  attackPct?: number;
  armorPct?: number;
  mpPct?: number;
  crit?: number;
  haste?: number;
  critMult?: number;
  /** engine effect text (see combat/engine.ts) */
  effect?: string;
  /** extra gold from boss fights */
  goldPct?: number;
}

export interface RaceDef {
  id: RaceId;
  name: string;
  icon: string;
  blurb: string;
  /** short buff summary for the UI */
  perk: string;
  bonus: RaceBonus;
  skinTones: number[];
}

export const RACES: Record<RaceId, RaceDef> = {
  human: { id: "human", name: "Human", icon: "🧑", blurb: "Adaptable and stubborn.", perk: "Versatile: +5% HP, +5% damage, +2% crit", bonus: { hpPct: 0.05, attackPct: 0.05, crit: 2 }, skinTones: [0, 1, 2, 3, 4, 5, 6] },
  elf: { id: "elf", name: "Elf", icon: "🧝", blurb: "Graceful, long-lived and sharp-eyed.", perk: "Keen Eyes: +6% crit, +6% haste", bonus: { crit: 6, haste: 6 }, skinTones: [0, 1, 2, 3, 7] },
  dwarf: { id: "dwarf", name: "Dwarf", icon: "🧔", blurb: "Short, broad and hard as stone.", perk: "Stoneskin: +20% armor, +6% HP", bonus: { armorPct: 0.2, hpPct: 0.06 }, skinTones: [0, 1, 2, 3, 4, 5] },
  orc: { id: "orc", name: "Orc", icon: "👹", blurb: "Big tusks, bigger swings.", perk: "Bloodrage: +12% damage", bonus: { attackPct: 0.12 }, skinTones: [8, 9] },
  gnome: { id: "gnome", name: "Gnome", icon: "🧙", blurb: "Tiny tinkerers with huge ideas.", perk: "Tinker Mind: +20% MP, +25% crit damage", bonus: { mpPct: 0.2, critMult: 0.25 }, skinTones: [0, 1, 2, 3] },
  goblin: { id: "goblin", name: "Goblin", icon: "👺", blurb: "Quick, sneaky and very into shiny things.", perk: "Greedy: +25% boss gold, +5% haste", bonus: { goldPct: 0.25, haste: 5 }, skinTones: [10, 11] },
  undead: { id: "undead", name: "Undead", icon: "💀", blurb: "Already died once. Didn't take.", perk: "Unliving: heal for 8% of damage dealt", bonus: { effect: "Heal for 8% of damage dealt" }, skinTones: [12, 13] },
  halfling: { id: "halfling", name: "Halfling", icon: "🍀", blurb: "Small, cheerful and impossibly lucky.", perk: "Lucky: +5% crit, +1 potion per fight", bonus: { crit: 5, effect: "+1 potion per fight" }, skinTones: [0, 1, 2, 3, 4, 5] },
};

export const DEFAULT_RACE: RaceId = "human";
