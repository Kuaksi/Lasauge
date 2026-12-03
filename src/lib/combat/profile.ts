import type { ClassId } from "@/lib/character/classes";
import { sumStats, type ItemLike } from "@/lib/gear/items";
import type { HeroProfile } from "./engine";
import { deriveStats } from "./stats";
import { resolveLoadout, specBonuses, talentBonuses } from "./talents";
import { CLASS_TRAITS } from "./traits";
import { MAX_PETS, PET_BY_ID, parsePartyEntry, petPower } from "@/lib/game/pets";
import { blessingPct, type Blessing } from "@/lib/game/blessings";
import { activeSetBonuses } from "@/lib/gear/sets";
import { DEFAULT_RACE, RACES, type RaceId } from "@/lib/character/races";

export interface ProfileExtras {
  race?: RaceId;
  /** pet ids brought to the fight (captured monsters) */
  party?: unknown;
  /** saved ability loadout */
  loadout?: unknown;
  /** today's blessings from daily answers */
  blessings?: Blessing[];
}

/** Build the combat profile from class, level, equipped items, talents, pets and loadout (same on client and server). */
export function buildProfile(name: string, cls: ClassId, level: number, equipped: (ItemLike & { uniqueEffect?: string | null })[], talents: unknown, extras: ProfileExtras = {}): HeroProfile {
  const race = extras.race ?? DEFAULT_RACE;
  const party = partyPets(cls, extras.party);
  const bonus = talentBonuses(cls, talents);
  if (CLASS_TRAITS[cls].hpPct) bonus.hpPct = (bonus.hpPct ?? 0) + CLASS_TRAITS[cls].hpPct;
  for (const p of party) bonus.hpPct = (bonus.hpPct ?? 0) + petPower(p, p.grade).hpPct;
  const blessings = extras.blessings ?? [];
  bonus.attackPct = (bonus.attackPct ?? 0) + blessingPct(blessings, "might");
  bonus.hpPct = (bonus.hpPct ?? 0) + blessingPct(blessings, "vigor");
  const setEffects: string[] = [];
  const b = bonus as typeof bonus & { armorPct?: number; critMult?: number; mpPct?: number };
  // racial bonus
  const rb = (RACES[race] ?? RACES[DEFAULT_RACE]).bonus;
  if (rb.hpPct) b.hpPct = (b.hpPct ?? 0) + rb.hpPct;
  if (rb.attackPct) b.attackPct = (b.attackPct ?? 0) + rb.attackPct;
  if (rb.armorPct) b.armorPct = (b.armorPct ?? 0) + rb.armorPct;
  if (rb.mpPct) b.mpPct = (b.mpPct ?? 0) + rb.mpPct;
  if (rb.critMult) b.critMult = (b.critMult ?? 0) + rb.critMult;
  if (rb.crit) b.crit = (b.crit ?? 0) + rb.crit;
  if (rb.haste) b.haste = (b.haste ?? 0) + rb.haste;
  if (rb.effect) setEffects.push(rb.effect);
  for (const { active } of activeSetBonuses(equipped))
    for (const sb of active) {
      if (sb.hpPct) b.hpPct = (b.hpPct ?? 0) + sb.hpPct;
      if (sb.attackPct) b.attackPct = (b.attackPct ?? 0) + sb.attackPct;
      if (sb.armorPct) b.armorPct = (b.armorPct ?? 0) + sb.armorPct;
      if (sb.critMult) b.critMult = (b.critMult ?? 0) + sb.critMult;
      if (sb.crit) b.crit = (b.crit ?? 0) + sb.crit;
      if (sb.haste) b.haste = (b.haste ?? 0) + sb.haste;
      if (sb.effect) setEffects.push(sb.effect);
    }
  const stats = deriveStats(cls, level, sumStats(equipped), b);
  return {
    name,
    cls,
    level,
    stats,
    abilities: resolveLoadout(cls, talents, extras.loadout),
    specDmg: specBonuses(cls, talents),
    uniqueEffects: [...equipped.map((i) => i.uniqueEffect).filter((x): x is string => !!x), ...setEffects],
    pets: party.map((p) => ({ id: p.id, name: p.name, sprite: p.sprite, strike: petPower(p, p.grade).strike, grade: p.grade, ...(p.bossStrike ? { bossStrike: p.bossStrike } : {}) })),
  };
}

/** Valid pets from a saved party (unknown ids dropped; hunters bring one fewer, their wolf takes a spot). */
export function partyPets(cls: ClassId, raw: unknown) {
  const entries = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string").map(parsePartyEntry) : [];
  const seen = new Set<string>();
  return entries
    .filter((e) => PET_BY_ID[e.id] && !seen.has(e.id) && seen.add(e.id))
    .map((e) => ({ ...PET_BY_ID[e.id], grade: e.grade }))
    .slice(0, MAX_PETS - (cls === "hunter" ? 1 : 0));
}
