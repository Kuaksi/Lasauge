import type { ClassId } from "@/lib/character/classes";
import { sumStats, type ItemLike } from "@/lib/gear/items";
import type { HeroProfile } from "./engine";
import { deriveStats } from "./stats";
import { skillMods, talentBonuses } from "./talents";
import { PET_BY_ID, PET_POWER } from "@/lib/game/pets";
import { activeSetBonuses } from "@/lib/gear/sets";
import { DEFAULT_RACE, RACES, type RaceId } from "@/lib/character/races";

/** Build the combat profile from class, level, equipped items and talents (same on client and server). */
export function buildProfile(name: string, cls: ClassId, level: number, equipped: (ItemLike & { uniqueEffect?: string | null })[], talents: unknown, petId?: string | null, race: RaceId = DEFAULT_RACE): HeroProfile {
  const petDef = petId ? PET_BY_ID[petId] : undefined;
  const petPower = petDef ? PET_POWER[petDef.rarity] : null;
  const bonus = talentBonuses(cls, talents);
  if (petPower) {
    bonus.hpPct = (bonus.hpPct ?? 0) + petPower.hpPct;
    bonus.crit = (bonus.crit ?? 0) + petPower.crit;
  }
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
  const { mods, ultimate } = skillMods(cls, talents);
  return {
    name,
    cls,
    level,
    stats,
    mods,
    ultimate,
    uniqueEffects: [...equipped.map((i) => i.uniqueEffect).filter((x): x is string => !!x), ...setEffects],
    pet: petDef && petPower ? { id: petDef.id, name: petDef.name, sprite: petDef.sprite, strike: petPower.strike } : null,
  };
}
