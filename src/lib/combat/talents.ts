/**
 * Radial talent tree (one per class). The tree has 5 wedges, one per specialization (e.g. Fire, Frost,
 * Arcane, Dark and Light Mage). Each wedge is a 16-node graph that grows outward from the center:
 *   • minor nodes: small stat boosts (+3 Intellect, +2% Crit…) that shape the build
 *   • notables: bigger bonuses (+15% Fire damage, +8% max HP…)
 *   • ability nodes: unlock new combat abilities (2 per spec) and a huge capstone ability at the edge
 * A node can be learned once one of its linked inner nodes is learned (the first node links to the center).
 * Heroes earn 1 point per level (1 at level 1) and may mix specs freely. Respec costs Essence.
 */
import { CLASSES, type ClassId, type PrimaryStat } from "@/lib/character/classes";
import { ABILITIES, BASE_ABILITIES, LOADOUT_SIZE, SPECS, type SpecDef } from "./abilities";
import type { BaseStats } from "./stats";

export type PctField = "hpPct" | "attackPct" | "armorPct" | "mpPct" | "critMult";

export type TalentEffect =
  | { kind: "stat"; stat: keyof BaseStats; amount: number }
  | { kind: "pct"; field: PctField; amount: number }
  | { kind: "spec"; amount: number }
  | { kind: "ability"; ability: string };

export interface TalentNode {
  id: string;
  spec: string;
  /** index in the wedge template */
  slot: number;
  type: "minor" | "notable" | "ability" | "capstone";
  name: string;
  desc: string;
  icon: string;
  effect: TalentEffect;
  /** learn one of these first ("root" = the center) */
  links: string[];
  reqLevel: number;
  /** polar position inside the wedge: radius step 1–8, lateral −1…1 */
  r: number;
  a: number;
}

/** Wedge graph shared by every spec. */
const TEMPLATE: { type: TalentNode["type"]; r: number; a: number; links: number[] }[] = [
  { type: "minor", r: 1, a: 0, links: [-1] }, // 0
  { type: "ability", r: 2, a: 0, links: [0] }, // 1 — first spec ability (2 points in)
  { type: "minor", r: 2, a: -0.62, links: [0] }, // 2
  { type: "minor", r: 2, a: 0.62, links: [0] }, // 3
  { type: "notable", r: 3, a: -0.78, links: [2] }, // 4
  { type: "notable", r: 3, a: 0.78, links: [3] }, // 5
  { type: "minor", r: 3, a: 0, links: [1] }, // 6
  { type: "minor", r: 4, a: -0.42, links: [4, 6] }, // 7
  { type: "minor", r: 4, a: 0.42, links: [5, 6] }, // 8
  { type: "ability", r: 5, a: 0, links: [7, 8] }, // 9 — second spec ability
  { type: "minor", r: 5, a: -0.82, links: [7] }, // 10
  { type: "minor", r: 5, a: 0.82, links: [8] }, // 11
  { type: "notable", r: 6, a: -0.5, links: [10, 9] }, // 12
  { type: "notable", r: 6, a: 0.5, links: [11, 9] }, // 13
  { type: "minor", r: 7, a: 0, links: [12, 13] }, // 14
  { type: "capstone", r: 8, a: 0, links: [14] }, // 15 — huge capstone ability
];
const MINOR_SLOTS = [0, 2, 3, 6, 7, 8, 10, 11, 14];
const NOTABLE_SLOTS = [4, 5, 12, 13];
export const CAPSTONE_LEVEL = 10;

const STAT_LABEL: Record<keyof BaseStats, string> = { str: "Strength", agi: "Agility", int: "Intellect", spi: "Spirit", sta: "Stamina", armor: "Armor", crit: "Crit", haste: "Haste", attack: "Attack Power" };
const STAT_ICON: Record<keyof BaseStats, string> = { str: "💪", agi: "🏃", int: "🧠", spi: "🕯", sta: "❤", armor: "🛡", crit: "🎯", haste: "⏱", attack: "⚔" };
const STAT_AMOUNT: Record<keyof BaseStats, number> = { str: 3, agi: 3, int: 3, spi: 3, sta: 4, armor: 10, crit: 2, haste: 3, attack: 3 };
const PCT_LABEL: Record<PctField, string> = { hpPct: "max HP", attackPct: "damage", armorPct: "armor", mpPct: "max MP", critMult: "crit damage" };
const PCT_ICON: Record<PctField, string> = { hpPct: "💗", attackPct: "🔥", armorPct: "🏰", mpPct: "💧", critMult: "💥" };

type Notable = { name: string } & ({ pct: PctField; amount: number } | { spec: number });

/** Minor-node stat pattern ("P" = class primary) and the 4 notables of every spec. */
const FLAVOR: Record<string, { minors: (keyof BaseStats | "P")[]; notables: [Notable, Notable, Notable, Notable] }> = {
  // wizard
  "wizard:fire": { minors: ["P", "crit", "P", "P", "crit", "haste", "P", "sta", "P"], notables: [{ name: "Kindling", spec: 0.15 }, { name: "Combustion", pct: "critMult", amount: 0.2 }, { name: "Inferno", spec: 0.2 }, { name: "Pyromaniac", pct: "attackPct", amount: 0.06 }] },
  "wizard:frost": { minors: ["P", "sta", "P", "armor", "P", "sta", "P", "crit", "P"], notables: [{ name: "Shatter", spec: 0.15 }, { name: "Frozen Core", pct: "hpPct", amount: 0.08 }, { name: "Deep Freeze", spec: 0.2 }, { name: "Ice Armor", pct: "armorPct", amount: 0.2 }] },
  "wizard:arcane": { minors: ["P", "spi", "P", "haste", "P", "spi", "P", "haste", "P"], notables: [{ name: "Arcane Power", spec: 0.15 }, { name: "Mana Font", pct: "mpPct", amount: 0.2 }, { name: "Arcane Mastery", spec: 0.2 }, { name: "Presence of Mind", pct: "attackPct", amount: 0.06 }] },
  "wizard:dark": { minors: ["P", "sta", "P", "crit", "P", "sta", "P", "spi", "P"], notables: [{ name: "Shadow Weave", spec: 0.15 }, { name: "Soul Siphon", pct: "hpPct", amount: 0.08 }, { name: "Dark Pact", spec: 0.2 }, { name: "Malice", pct: "critMult", amount: 0.2 }] },
  "wizard:light": { minors: ["P", "spi", "P", "sta", "P", "armor", "P", "spi", "P"], notables: [{ name: "Radiance", spec: 0.15 }, { name: "Blessed", pct: "hpPct", amount: 0.08 }, { name: "Holy Wrath", spec: 0.2 }, { name: "Sanctity", pct: "armorPct", amount: 0.2 }] },
  // rogue
  "rogue:assassin": { minors: ["P", "crit", "P", "crit", "P", "attack", "P", "crit", "P"], notables: [{ name: "Cold Blood", spec: 0.15 }, { name: "Lethality", pct: "critMult", amount: 0.25 }, { name: "Killer Instinct", spec: 0.2 }, { name: "Ruthless", pct: "attackPct", amount: 0.06 }] },
  "rogue:venom": { minors: ["P", "sta", "P", "attack", "P", "haste", "P", "sta", "P"], notables: [{ name: "Virulence", spec: 0.15 }, { name: "Toxic Blood", pct: "hpPct", amount: 0.08 }, { name: "Neurotoxin", spec: 0.2 }, { name: "Venom Mastery", pct: "attackPct", amount: 0.06 }] },
  "rogue:shadow": { minors: ["P", "haste", "P", "sta", "P", "crit", "P", "haste", "P"], notables: [{ name: "Night Blade", spec: 0.15 }, { name: "Shroud", pct: "armorPct", amount: 0.2 }, { name: "Umbral Edge", spec: 0.2 }, { name: "Dark Agility", pct: "critMult", amount: 0.2 }] },
  "rogue:duelist": { minors: ["P", "haste", "P", "attack", "P", "crit", "P", "haste", "P"], notables: [{ name: "Combo Master", spec: 0.15 }, { name: "Swashbuckler", pct: "attackPct", amount: 0.06 }, { name: "Blade Flurry", spec: 0.2 }, { name: "Parry", pct: "hpPct", amount: 0.08 }] },
  "rogue:trickster": { minors: ["P", "sta", "P", "spi", "P", "haste", "P", "sta", "P"], notables: [{ name: "Dirty Tricks", spec: 0.15 }, { name: "Escape Artist", pct: "hpPct", amount: 0.08 }, { name: "Demolitions", spec: 0.2 }, { name: "Pickpocket", pct: "mpPct", amount: 0.2 }] },
  // warrior
  "warrior:arms": { minors: ["P", "attack", "P", "crit", "P", "attack", "P", "crit", "P"], notables: [{ name: "Weapon Master", spec: 0.15 }, { name: "Deep Wounds", pct: "critMult", amount: 0.2 }, { name: "Colossus Smash", spec: 0.2 }, { name: "Two-Hander", pct: "attackPct", amount: 0.06 }] },
  "warrior:fury": { minors: ["P", "haste", "P", "sta", "P", "haste", "P", "crit", "P"], notables: [{ name: "Bloodlust", spec: 0.15 }, { name: "Enrage", pct: "attackPct", amount: 0.06 }, { name: "Unbridled Fury", spec: 0.2 }, { name: "Thick Hide", pct: "hpPct", amount: 0.08 }] },
  "warrior:guardian": { minors: ["sta", "armor", "sta", "armor", "P", "sta", "armor", "sta", "P"], notables: [{ name: "Bulwark", pct: "armorPct", amount: 0.2 }, { name: "Iron Skin", pct: "hpPct", amount: 0.1 }, { name: "Shield Mastery", spec: 0.2 }, { name: "Fortress", pct: "hpPct", amount: 0.1 }] },
  "warrior:warlord": { minors: ["P", "sta", "P", "spi", "P", "attack", "P", "sta", "P"], notables: [{ name: "Inspiring Presence", spec: 0.15 }, { name: "Tactician", pct: "mpPct", amount: 0.2 }, { name: "Glory", spec: 0.2 }, { name: "Commander", pct: "attackPct", amount: 0.06 }] },
  "warrior:crusader": { minors: ["P", "spi", "P", "armor", "P", "sta", "P", "spi", "P"], notables: [{ name: "Zeal", spec: 0.15 }, { name: "Divine Favor", pct: "hpPct", amount: 0.08 }, { name: "Righteous Fury", spec: 0.2 }, { name: "Holy Plate", pct: "armorPct", amount: 0.2 }] },
  // shaman
  "shaman:storm": { minors: ["P", "haste", "P", "crit", "P", "haste", "P", "int", "P"], notables: [{ name: "Static Charge", spec: 0.15 }, { name: "Overload", pct: "critMult", amount: 0.2 }, { name: "Storm Lord", spec: 0.2 }, { name: "Lightning Rod", pct: "attackPct", amount: 0.06 }] },
  "shaman:earth": { minors: ["sta", "P", "armor", "P", "sta", "armor", "P", "sta", "P"], notables: [{ name: "Stoneskin", pct: "armorPct", amount: 0.2 }, { name: "Bedrock", pct: "hpPct", amount: 0.1 }, { name: "Tectonic Fury", spec: 0.2 }, { name: "Mountain Heart", pct: "hpPct", amount: 0.08 }] },
  "shaman:water": { minors: ["P", "int", "P", "sta", "P", "int", "P", "sta", "P"], notables: [{ name: "Tidal Force", spec: 0.15 }, { name: "Deep Waters", pct: "mpPct", amount: 0.2 }, { name: "Ocean's Grace", spec: 0.2 }, { name: "Purity", pct: "hpPct", amount: 0.08 }] },
  "shaman:flame": { minors: ["P", "crit", "P", "int", "P", "crit", "P", "haste", "P"], notables: [{ name: "Magma Heart", spec: 0.15 }, { name: "Molten Fury", pct: "critMult", amount: 0.2 }, { name: "Ashbringer", spec: 0.2 }, { name: "Fire Spirit", pct: "attackPct", amount: 0.06 }] },
  "shaman:spirit": { minors: ["P", "sta", "P", "haste", "P", "crit", "P", "sta", "P"], notables: [{ name: "Ancestral Bond", spec: 0.15 }, { name: "Spirit Link", pct: "hpPct", amount: 0.08 }, { name: "Elder Spirits", spec: 0.2 }, { name: "Feral Spirit", pct: "attackPct", amount: 0.06 }] },
  // hunter
  "hunter:marksman": { minors: ["P", "crit", "P", "attack", "P", "crit", "P", "haste", "P"], notables: [{ name: "Eagle Eye", spec: 0.15 }, { name: "Deadeye", pct: "critMult", amount: 0.25 }, { name: "Sniper Training", spec: 0.2 }, { name: "Careful Aim", pct: "attackPct", amount: 0.06 }] },
  "hunter:beast": { minors: ["P", "sta", "P", "attack", "P", "sta", "P", "haste", "P"], notables: [{ name: "Pack Leader", spec: 0.15 }, { name: "Thick Fur", pct: "hpPct", amount: 0.08 }, { name: "Alpha", spec: 0.2 }, { name: "Feeding Frenzy", pct: "attackPct", amount: 0.06 }] },
  "hunter:trapper": { minors: ["P", "sta", "P", "spi", "P", "armor", "P", "sta", "P"], notables: [{ name: "Trap Mastery", spec: 0.15 }, { name: "Survivalist", pct: "hpPct", amount: 0.08 }, { name: "Shrapnel", spec: 0.2 }, { name: "Camouflage", pct: "armorPct", amount: 0.2 }] },
  "hunter:volley": { minors: ["P", "haste", "P", "attack", "P", "haste", "P", "crit", "P"], notables: [{ name: "Quiver Master", spec: 0.15 }, { name: "Barbed Arrows", pct: "attackPct", amount: 0.06 }, { name: "Endless Quiver", spec: 0.2 }, { name: "Volley Fire", pct: "critMult", amount: 0.2 }] },
  "hunter:wild": { minors: ["P", "spi", "P", "sta", "P", "spi", "P", "sta", "P"], notables: [{ name: "Call of the Wild", spec: 0.15 }, { name: "Nature's Blessing", pct: "hpPct", amount: 0.08 }, { name: "Thorns", spec: 0.2 }, { name: "Lifebloom", pct: "mpPct", amount: 0.2 }] },
};

function buildSpec(cls: ClassId, spec: SpecDef): TalentNode[] {
  const primary: PrimaryStat = CLASSES[cls].primary;
  const flavor = FLAVOR[`${cls}:${spec.id}`];
  const abilityIds = spec.abilities.map((a) => a.id);
  return TEMPLATE.map((t, slot) => {
    const id = `${cls}:${spec.id}:${slot}`;
    const links = t.links.map((l) => (l < 0 ? "root" : `${cls}:${spec.id}:${l}`));
    const base = { id, spec: spec.id, slot, type: t.type, links, r: t.r, a: t.a, reqLevel: t.type === "capstone" ? CAPSTONE_LEVEL : 1 };
    if (t.type === "ability" || t.type === "capstone") {
      const ab = ABILITIES[abilityIds[slot === 1 ? 0 : slot === 9 ? 1 : 2]];
      return { ...base, name: ab.name, icon: ab.icon, desc: `${t.type === "capstone" ? "Capstone ability" : "New ability"}: ${ab.desc}`, effect: { kind: "ability", ability: ab.id } };
    }
    if (t.type === "notable") {
      const n = flavor.notables[NOTABLE_SLOTS.indexOf(slot)];
      if ("spec" in n) return { ...base, name: n.name, icon: spec.icon, desc: `+${Math.round(n.spec * 100)}% damage with ${spec.name} abilities.`, effect: { kind: "spec", amount: n.spec } };
      return { ...base, name: n.name, icon: PCT_ICON[n.pct], desc: `+${Math.round(n.amount * 100)}% ${PCT_LABEL[n.pct]}.`, effect: { kind: "pct", field: n.pct, amount: n.amount } };
    }
    const key = flavor.minors[MINOR_SLOTS.indexOf(slot)];
    const stat = key === "P" ? primary : key;
    const amount = STAT_AMOUNT[stat];
    return { ...base, name: `+${amount}${stat === "crit" || stat === "haste" ? "%" : ""} ${STAT_LABEL[stat]}`, icon: STAT_ICON[stat], desc: `+${amount}${stat === "crit" || stat === "haste" ? "%" : ""} ${STAT_LABEL[stat]}.`, effect: { kind: "stat", stat, amount } };
  });
}

export const TALENT_TREES: Record<ClassId, TalentNode[]> = Object.fromEntries(
  (Object.keys(SPECS) as ClassId[]).map((cls) => [cls, SPECS[cls].flatMap((s) => buildSpec(cls, s))]),
) as Record<ClassId, TalentNode[]>;
const NODE_BY_ID: Record<string, TalentNode> = Object.fromEntries(Object.values(TALENT_TREES).flat().map((n) => [n.id, n]));

/** Learned node ids → rank (always 1). Unknown ids (old trees) are dropped, refunding the points. */
export type TalentRanks = Record<string, number>;

export function parseTalents(raw: unknown): TalentRanks {
  if (!raw || typeof raw !== "object") return {};
  const out: TalentRanks = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === "number" && v > 0 && NODE_BY_ID[k]) out[k] = 1;
  return out;
}

/** 1 ability point per level, starting with 1 at level 1. */
export function pointsTotal(level: number) {
  return Math.max(1, level);
}
export function pointsSpent(ranks: TalentRanks) {
  return Object.keys(ranks).length;
}

/** Essence cost to reset the tree. */
export function respecCost(ranks: TalentRanks) {
  return pointsSpent(ranks) * 10;
}

/** Why a point can't be spent on a node (null = allowed). */
export function canSpend(cls: ClassId, level: number, ranks: TalentRanks, nodeId: string): string | null {
  const node = NODE_BY_ID[nodeId];
  if (!node || !nodeId.startsWith(`${cls}:`)) return "Unknown talent.";
  if (ranks[nodeId]) return "Already learned.";
  if (pointsSpent(ranks) >= pointsTotal(level)) return "No points left — level up to earn more.";
  if (level < node.reqLevel) return `Requires level ${node.reqLevel}.`;
  if (!node.links.some((l) => l === "root" || ranks[l])) return "Learn a connected talent first.";
  return null;
}

export interface TalentBonus extends Partial<BaseStats> {
  hpPct?: number;
  attackPct?: number;
  armorPct?: number;
  mpPct?: number;
  critMult?: number;
}

/** Stat bonuses from the tree, in the shape deriveStats() takes. */
export function talentBonuses(cls: ClassId, raw: unknown): TalentBonus {
  const ranks = parseTalents(raw);
  const out: TalentBonus = {};
  for (const id of Object.keys(ranks)) {
    const n = NODE_BY_ID[id];
    if (!n || !id.startsWith(`${cls}:`)) continue;
    if (n.effect.kind === "stat") out[n.effect.stat] = (out[n.effect.stat] ?? 0) + n.effect.amount;
    if (n.effect.kind === "pct") out[n.effect.field] = (out[n.effect.field] ?? 0) + n.effect.amount;
  }
  return out;
}

/** Damage bonus per spec id. */
export function specBonuses(cls: ClassId, raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of Object.keys(parseTalents(raw))) {
    const n = NODE_BY_ID[id];
    if (n?.effect.kind === "spec" && id.startsWith(`${cls}:`)) out[n.spec] = (out[n.spec] ?? 0) + n.effect.amount;
  }
  return out;
}

/** Every ability the hero knows: the 3 starting ones plus those unlocked in the tree. */
export function learnedAbilities(cls: ClassId, raw: unknown): string[] {
  const out = [...BASE_ABILITIES[cls]];
  for (const id of Object.keys(parseTalents(raw))) {
    const n = NODE_BY_ID[id];
    if (n?.effect.kind === "ability" && id.startsWith(`${cls}:`)) out.push(n.effect.ability);
  }
  return out;
}

/** The (up to 4) abilities taken into battle: the saved loadout, cleaned up, topped up with learned ones. */
export function resolveLoadout(cls: ClassId, talents: unknown, saved: unknown): string[] {
  const learned = learnedAbilities(cls, talents);
  const picked = Array.isArray(saved) ? [...new Set(saved.filter((x): x is string => typeof x === "string" && learned.includes(x)))] : [];
  for (const id of learned) if (picked.length < LOADOUT_SIZE && !picked.includes(id) && !Array.isArray(saved)) picked.push(id);
  if (!picked.length) return learned.slice(0, LOADOUT_SIZE);
  return picked.slice(0, LOADOUT_SIZE);
}
