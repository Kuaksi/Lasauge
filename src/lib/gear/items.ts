import { CLASSES, type ClassId, type PrimaryStat } from "@/lib/character/classes";
import { GEAR, TIER_BY_ID, type Slot, type Tier } from "@/lib/game/config";
import { ARMOR_FAMILY_BY_CLASS } from "@/lib/sprites/hero-manifest";
import gearNames from "../../../data/gear-names.json";
import { EPIC_REFS, LEGENDARY_REFS } from "./references";
import { SETS, type GearSet, type SetFocus } from "./sets";
import type { UniqueDef } from "./uniques";

/** Curated item names (data/gear-names.json, imported from the design sheet), keyed by our slot ids. */
const SHEET_SLOT: Record<Slot, string> = {
  weapon: "Weapons", offhand: "Shield", helmet: "Hat", chest: "Chest", pants: "Pants", gloves: "Gloves",
  boots: "Shoes", belt: "Belt", cape: "Cape", amulet: "Amulet", ring: "Ring",
};
const NAMES = gearNames as Record<string, Partial<Record<Tier, string[]>>>;

export function namePoolFor(slot: Slot, tier: Tier): string[] {
  return NAMES[SHEET_SLOT[slot]]?.[tier] ?? [];
}

export type StatKey = "str" | "agi" | "int" | "spi" | "sta" | "armor" | "crit" | "haste" | "attack";
export type ItemStats = Partial<Record<StatKey, number>>;

export const STAT_LABELS: Record<StatKey, string> = {
  str: "STR",
  agi: "AGI",
  int: "INT",
  spi: "SPI",
  sta: "STA",
  armor: "Armor",
  crit: "Crit %",
  haste: "Haste %",
  attack: "Attack",
};

export interface GeneratedItem {
  slot: Slot;
  tier: Tier;
  baseType: string;
  name: string;
  itemLevel: number;
  stats: ItemStats;
  uniqueEffect: string | null;
  /** gear set this piece belongs to (rare+) */
  setId: string | null;
  /** Mythic unique id (one-of-a-kind) */
  uniqueId: string | null;
}

export interface ItemLike {
  slot: string;
  tier: string;
  itemLevel: number;
  upgradeLevel: number;
  stats: unknown;
  setId?: string | null;
}

const BASES: Record<Exclude<Slot, "weapon">, Record<"cloth" | "leather" | "plate", string[]>> = {
  helmet: { cloth: ["Hood", "Hat", "Circlet"], leather: ["Cowl", "Cap", "Mask"], plate: ["Helm", "Greathelm", "Visage"] },
  chest: { cloth: ["Robe", "Vestments", "Raiment"], leather: ["Jerkin", "Tunic", "Harness"], plate: ["Breastplate", "Hauberk", "Cuirass"] },
  pants: { cloth: ["Trousers", "Leggings", "Wraps"], leather: ["Breeches", "Leggings", "Chaps"], plate: ["Greaves", "Legplates", "Tassets"] },
  amulet: { cloth: ["Amulet", "Pendant", "Talisman"], leather: ["Charm", "Pendant", "Fang Necklace"], plate: ["Medallion", "Amulet", "Torc"] },
  gloves: { cloth: ["Handwraps", "Gloves", "Mitts"], leather: ["Grips", "Gloves", "Bracers"], plate: ["Gauntlets", "Fists", "Handguards"] },
  boots: { cloth: ["Slippers", "Sandals", "Shoes"], leather: ["Boots", "Treads", "Striders"], plate: ["Sabatons", "Warboots", "Stompers"] },
  belt: { cloth: ["Sash", "Cord", "Girdle"], leather: ["Belt", "Strap", "Bandolier"], plate: ["Waistguard", "Girdle", "Buckle"] },
  cape: { cloth: ["Cloak", "Mantle", "Shawl"], leather: ["Cape", "Drape", "Shroud"], plate: ["Cape", "Banner Cloak", "Warcloak"] },
  ring: { cloth: ["Ring", "Band", "Loop"], leather: ["Ring", "Signet", "Band"], plate: ["Ring", "Seal", "Signet"] },
  offhand: { cloth: ["Tome", "Orb", "Grimoire"], leather: ["Quiver", "Parrying Dagger", "Buckler"], plate: ["Shield", "Kite Shield", "Tower Shield"] },
};

/** Off-hand bases depend on class rather than armor family. */
const OFFHAND_BASES: Record<ClassId, string[]> = {
  wizard: ["Tome", "Orb", "Grimoire"],
  rogue: ["Parrying Dagger", "Smoke Pouch", "Buckler"],
  warrior: ["Shield", "Kite Shield", "Tower Shield"],
  shaman: ["Spirit Fetish", "Orb", "Totem Charm"],
  hunter: ["Quiver", "Lure Horn", "Buckler"],
};

const WEAPON_BASES: Record<ClassId, string[]> = {
  wizard: ["Staff", "Wand", "Spellstaff"],
  rogue: ["Dual Daggers", "Twin Shivs", "Dual Kris"],
  warrior: ["Longsword", "Greataxe", "Broadsword"],
  shaman: ["Totem Mace", "Spirit Maul", "Totem Club"],
  hunter: ["Bow", "Longbow", "Recurve Bow"],
};

const ADJECTIVES: Record<Tier, string[]> = {
  common: ["Worn", "Simple", "Patched", "Plain", "Sturdy", "Old"],
  uncommon: ["Polished", "Reinforced", "Hunter's", "Tempered", "Fine", "Keen"],
  rare: ["Frostwoven", "Runed", "Gleaming", "Stormforged", "Moonlit", "Ironbark"],
  epic: ["Frostwoven", "Voidtouched", "Dragonscale", "Starforged", "Shadowsilk", "Emberheart"],
  legendary: ["Sunforged", "Kingsguard", "Wyrmbone", "Celestial", "Doomforged", "Phoenix"],
  mythic: ["Glitchborn", "Worldbreaker", "Eternal", "Godslayer", "Paradox", "Infinite"],
  lasauge: ["LASAUGE!"],
};

export const LEGACY_SUFFIXES = ["the Owl", "the Bear", "the Fox", "the Wolf", "the Hawk", "the Tiger", "the Whale", "the Crit", "the Speedrunner", "Lag", "the Respawn", "the Patch", "the Boss", "the Combo", "Frames", "the Pixel", "the Dragon", "Ages", "the Final Hit", "the Hidden Level"];

/** Mythic unique effects, per class. Engine reads these by exact text. */
export const UNIQUE_EFFECTS: Record<ClassId, string[]> = {
  wizard: ["Fireball chains to 1 extra target", "Frost Nova also deals heavy damage", "Arcane Barrage fires 2 extra bolts"],
  rogue: ["Poison stacks twice as fast", "Backstab always crits", "Smoke Bomb lasts twice as long"],
  warrior: ["Cleave hits twice", "Shield Wall reflects damage", "Battle Cry heals 15% HP"],
  shaman: ["Chain Lightning jumps 2 extra times", "Healing Totem heals twice as fast", "Earthbind also stuns"],
  hunter: ["Pet attacks twice", "Aimed Shot ignores armor", "Multi-Shot fires twice"],
};

export const PRIMARY_STATS: PrimaryStat[] = ["str", "agi", "int", "spi"];

type Rand = () => number;
const pick = <T,>(rand: Rand, xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];

/** Stat budget: grows with rarity AND item level (= your level when it dropped), so higher-level drops give more. */
export function mainBudget(tier: Tier, itemLevel: number): number {
  return TIER_BY_ID[tier].gearMultiplier * (6 + itemLevel * 3);
}

/** Chance that a drop of this tier belongs to a gear set. */
export const SET_CHANCE: Record<Tier, number> = { common: 0, uncommon: 0, rare: 0.35, epic: 0.5, legendary: 0.65, mythic: 0, lasauge: 0 };
const FOCUS_SUFFIX: Record<SetFocus, string> = { crit: "of Precision", armor: "of the Bulwark", haste: "of Swiftness", power: "of Power" };

export function baseTypeFor(cls: ClassId, slot: Slot, rand: Rand, first = false): string {
  if (slot === "weapon") return first ? WEAPON_BASES[cls][0] : pick(rand, WEAPON_BASES[cls]);
  if (slot === "offhand") return first ? OFFHAND_BASES[cls][0] : pick(rand, OFFHAND_BASES[cls]);
  const list = BASES[slot][ARMOR_FAMILY_BY_CLASS[cls]];
  return first ? list[0] : pick(rand, list);
}

export function generateItem(opts: { cls: ClassId; slot: Slot; tier: Tier; itemLevel: number; rand?: Rand; starter?: boolean; unique?: UniqueDef; noSet?: boolean }): GeneratedItem {
  const rand = opts.rand ?? Math.random;
  const { cls, slot, unique } = opts;
  const tier: Tier = unique ? (unique.tier ?? "mythic") : opts.tier;
  // LASAUGE! items are cosmetic only: no stats, no effect; their art id lives in baseType
  if (unique?.tier === "lasauge") return { slot, tier, baseType: unique.id, name: unique.name, itemLevel: Math.max(1, opts.itemLevel), stats: {}, uniqueEffect: null, setId: null, uniqueId: null };
  const itemLevel = Math.max(1, opts.itemLevel);
  const primary = CLASSES[cls].primary;
  const budget = mainBudget(tier, itemLevel) * (unique ? 1.1 : 1);
  const set: GearSet | null = !opts.starter && !unique && !opts.noSet && rand() < SET_CHANCE[tier] ? pick(rand, SETS) : null;
  const focus: SetFocus = set?.focus ?? pick(rand, ["crit", "armor", "haste", "power"] as SetFocus[]);
  const stats: ItemStats = {};
  const add = (k: StatKey, v: number) => {
    stats[k] = Math.round(((stats[k] ?? 0) + v) * 10) / 10;
  };

  const famMult = { cloth: 0.6, leather: 1, plate: 1.6 }[ARMOR_FAMILY_BY_CLASS[cls]];
  switch (slot) {
    case "weapon":
      add("attack", Math.round(budget * 0.9));
      add(primary, Math.round(budget * 0.45));
      break;
    case "amulet":
    case "ring":
      add(primary, Math.round(budget * 0.4));
      add(slot === "ring" ? "crit" : "sta", slot === "ring" ? Math.round(Math.max(1, budget * 0.05) * 10) / 10 : Math.round(budget * 0.2));
      break;
    case "offhand":
      if (cls === "warrior") add("armor", Math.round(budget * 0.9));
      else add("attack", Math.round(budget * 0.35));
      add(primary, Math.round(budget * 0.35));
      add("sta", Math.round(budget * 0.2));
      break;
    case "cape":
      add("armor", Math.round(budget * 0.3 * famMult));
      add(primary, Math.round(budget * 0.3));
      add("haste", Math.round(Math.max(1, budget * 0.03) * 10) / 10);
      break;
    default: {
      const armorShare: Record<string, number> = { helmet: 0.5, chest: 0.8, pants: 0.65, gloves: 0.35, boots: 0.4, belt: 0.3 };
      add("armor", Math.round(budget * (armorShare[slot] ?? 0.4) * famMult));
      add(primary, Math.round(budget * 0.35));
      add("sta", Math.round(budget * 0.3));
    }
  }

  // Secondary stats all go into the item's focus — that's what makes crit / tank / speed / damage builds.
  const secondaryCount = TIER_BY_ID[tier].secondaryStats;
  const focusStat: StatKey = focus === "power" ? primary : focus === "armor" ? (rand() < 0.5 ? "armor" : "sta") : focus;
  const secondaryScale = slot === "amulet" || slot === "ring" ? 1.6 : 1;
  for (let i = 0; i < secondaryCount; i++) {
    const k = focusStat;
    if (k === "crit" || k === "haste") add(k, Math.round(Math.max(1, budget * 0.04 * secondaryScale) * 10) / 10);
    else add(k, Math.round(budget * 0.25 * secondaryScale));
  }

  const baseType = opts.starter ? baseTypeFor(cls, slot, rand, true) : baseTypeFor(cls, slot, rand);
  const namePool = opts.starter ? [] : namePoolFor(slot, tier);
  if (unique) return { slot, tier, baseType: "Unique", name: unique.name, itemLevel, stats, uniqueEffect: unique.effect, setId: null, uniqueId: unique.id };
  const adj = opts.starter ? "Recruit's" : pick(rand, ADJECTIVES[tier]);
  const suffix = TIER_BY_ID[tier].secondaryStats >= 1 && !opts.starter ? ` ${FOCUS_SUFFIX[focus]}` : "";
  const tierWord = tier === "common" ? "" : `${TIER_BY_ID[tier].label} `;
  const generatedName = `${tierWord}${adj} ${baseType}${suffix}`;
  // Epic / Legendary: movie & game references (sets keep their set name)
  const refName =
    opts.starter || set ? null : tier === "epic" ? `${pick(rand, EPIC_REFS).prefix} ${baseType}` : tier === "legendary" ? `${pick(rand, LEGENDARY_REFS[cls]).prefix} ${baseType}` : null;
  const name = set ? `${set.name} ${baseType}` : refName ?? (namePool.length ? pick(rand, namePool) : generatedName);
  const uniqueEffect = tier === "mythic" && (slot === "amulet" || slot === "weapon" || slot === "ring" || rand() < 0.5) ? pick(rand, UNIQUE_EFFECTS[cls]) : null;
  return { slot, tier, baseType, name, itemLevel, stats, uniqueEffect, setId: set?.id ?? null, uniqueId: null };
}

/** Item stats with upgrade levels applied (+6% per level). */
export function effectiveStats(item: ItemLike): ItemStats {
  const base = (item.stats ?? {}) as ItemStats;
  const mult = 1 + GEAR.upgradeStatBonus * item.upgradeLevel;
  const out: ItemStats = {};
  for (const [k, v] of Object.entries(base)) out[k as StatKey] = Math.round((v as number) * mult * 10) / 10;
  return out;
}

/** Weights used to rank items ("power score"). Primary stat counts for the class only. */
export function powerScore(item: ItemLike, cls: ClassId): number {
  const s = effectiveStats(item);
  const primary = CLASSES[cls].primary;
  let score = 0;
  score += (s.attack ?? 0) * 1.2;
  score += (s[primary] ?? 0) * 1.5;
  for (const p of PRIMARY_STATS) if (p !== primary) score += (s[p] ?? 0) * 0.2;
  score += (s.sta ?? 0) * 0.9;
  score += (s.armor ?? 0) * 0.35;
  score += (s.crit ?? 0) * 6;
  score += (s.haste ?? 0) * 5;
  return Math.round(score);
}

export function sumStats(items: ItemLike[]): ItemStats {
  const total: ItemStats = {};
  for (const it of items) for (const [k, v] of Object.entries(effectiveStats(it))) total[k as StatKey] = Math.round(((total[k as StatKey] ?? 0) + (v as number)) * 10) / 10;
  return total;
}
