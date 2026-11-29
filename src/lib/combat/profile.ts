import type { ClassId } from "@/lib/character/classes";
import { sumStats, type ItemLike } from "@/lib/gear/items";
import type { HeroProfile } from "./engine";
import { deriveStats } from "./stats";
import { skillMods, talentBonuses } from "./talents";

/** Build the combat profile from class, level, equipped items and talents (same on client and server). */
export function buildProfile(name: string, cls: ClassId, level: number, equipped: (ItemLike & { uniqueEffect?: string | null })[], talents: unknown): HeroProfile {
  const stats = deriveStats(cls, level, sumStats(equipped), talentBonuses(cls, talents));
  const { mods, ultimate } = skillMods(cls, talents);
  return {
    name,
    cls,
    level,
    stats,
    mods,
    ultimate,
    uniqueEffects: equipped.map((i) => i.uniqueEffect).filter((x): x is string => !!x),
  };
}
