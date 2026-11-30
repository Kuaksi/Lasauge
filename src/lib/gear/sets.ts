/**
 * Gear sets — the backbone of builds. Rare+ drops can belong to a set; wearing 2 / 4 / 6 pieces of the
 * same set unlocks its bonuses. Every set leans into one stat, so mixing sets and focus stats makes builds.
 */
export type SetFocus = "crit" | "armor" | "haste" | "power";

export interface SetBonus {
  pieces: 2 | 4 | 6;
  text: string;
  hpPct?: number;
  attackPct?: number;
  armorPct?: number;
  crit?: number;
  haste?: number;
  critMult?: number;
  /** engine effect text (see combat/engine.ts) */
  effect?: string;
}

export interface GearSet {
  id: string;
  name: string;
  focus: SetFocus;
  /** one-word build tag shown in the UI */
  build: string;
  bonuses: SetBonus[];
}

export const SETS: GearSet[] = [
  {
    id: "stormcaller",
    name: "Stormcaller",
    focus: "crit",
    build: "Crit",
    bonuses: [
      { pieces: 2, text: "+5% crit chance", crit: 5 },
      { pieces: 4, text: "+30% crit damage", critMult: 0.3 },
      { pieces: 6, text: "Your first attack each fight always crits; +5% crit chance", crit: 5, effect: "Your first attack each fight always crits" },
    ],
  },
  {
    id: "bulwark",
    name: "Bulwark",
    focus: "armor",
    build: "Tank",
    bonuses: [
      { pieces: 2, text: "+10% max HP", hpPct: 0.1 },
      { pieces: 4, text: "+25% armor", armorPct: 0.25 },
      { pieces: 6, text: "Take 30% less damage from charged attacks; +10% max HP", hpPct: 0.1, effect: "Take 30% less damage from charged attacks" },
    ],
  },
  {
    id: "quicksilver",
    name: "Quicksilver",
    focus: "haste",
    build: "Speed",
    bonuses: [
      { pieces: 2, text: "+8% haste", haste: 8 },
      { pieces: 4, text: "+12% haste", haste: 12 },
      { pieces: 6, text: "+1 potion per fight; +15% damage", attackPct: 0.15, effect: "+1 potion per fight" },
    ],
  },
  {
    id: "bloodfang",
    name: "Bloodfang",
    focus: "power",
    build: "Damage",
    bonuses: [
      { pieces: 2, text: "+8% damage", attackPct: 0.08 },
      { pieces: 4, text: "Heal for 8% of damage dealt", effect: "Heal for 8% of damage dealt" },
      { pieces: 6, text: "+15% damage", attackPct: 0.15 },
    ],
  },
];

export const SET_BY_ID: Record<string, GearSet> = Object.fromEntries(SETS.map((s) => [s.id, s]));

/** Count equipped pieces per set. */
export function setCounts(items: { setId?: string | null }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const i of items) if (i.setId && SET_BY_ID[i.setId]) m.set(i.setId, (m.get(i.setId) ?? 0) + 1);
  return m;
}

/** Bonuses unlocked by the equipped items. */
export function activeSetBonuses(items: { setId?: string | null }[]): { set: GearSet; count: number; active: SetBonus[] }[] {
  return [...setCounts(items).entries()].map(([id, count]) => {
    const set = SET_BY_ID[id];
    return { set, count, active: set.bonuses.filter((b) => count >= b.pieces) };
  });
}
