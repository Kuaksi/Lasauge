import type { ClassId } from "@/lib/character/classes";
import { sumStats, type ItemLike } from "@/lib/gear/items";
import type { HeroProfile } from "./engine";
import { deriveStats } from "./stats";
import { skillMods, talentBonuses } from "./talents";
import { PET_BY_ID, PET_POWER } from "@/lib/game/pets";

/** Build the combat profile from class, level, equipped items and talents (same on client and server). */
export function buildProfile(name: string, cls: ClassId, level: number, equipped: (ItemLike & { uniqueEffect?: string | null })[], talents: unknown, petId?: string | null): HeroProfile {
  const petDef = petId ? PET_BY_ID[petId] : undefined;
  const petPower = petDef ? PET_POWER[petDef.rarity] : null;
  const bonus = talentBonuses(cls, talents);
  if (petPower) {
    bonus.hpPct = (bonus.hpPct ?? 0) + petPower.hpPct;
    bonus.crit = (bonus.crit ?? 0) + petPower.crit;
  }
  const stats = deriveStats(cls, level, sumStats(equipped), bonus);
  const { mods, ultimate } = skillMods(cls, talents);
  return {
    name,
    cls,
    level,
    stats,
    mods,
    ultimate,
    uniqueEffects: equipped.map((i) => i.uniqueEffect).filter((x): x is string => !!x),
    pet: petDef && petPower ? { id: petDef.id, name: petDef.name, sprite: petDef.sprite, strike: petPower.strike } : null,
  };
}
