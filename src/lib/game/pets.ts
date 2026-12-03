import { TIER_BY_ID, type Tier } from "./config";
import { ZONES } from "@/lib/combat/stages";
import { EVENT_BOSSES, RAID_BOSSES } from "@/lib/raid/config";

/**
 * Pets are the monsters you defeat. Beat a monster in the campaign and it joins your collection for good;
 * bring up to 3 into each fight (hunters bring 2 plus their own wolf). Pets attack every turn and add a
 * little max HP. Pets from later zones — and zone bosses — are stronger.
 */
export interface PetDef {
  id: string;
  name: string;
  sprite: string;
  zone: number;
  boss: boolean;
  /** display rarity (colour/frame) */
  rarity: Tier;
  blurb: string;
  /** × strike against bosses (event reward pets) */
  bossStrike?: number;
}

export const MAX_PETS = 3;
const ZONE_RARITY: Tier[] = ["common", "uncommon", "rare", "epic", "legendary", "mythic"];

export const PETS: PetDef[] = ZONES.flatMap((z) => [
  ...z.monsters.map((m) => ({ id: m.id, name: m.name, sprite: m.sprite, zone: z.id, boss: false, rarity: ZONE_RARITY[z.id - 1], blurb: `Found in ${z.name}.` })),
  { id: z.boss.id, name: z.boss.name, sprite: z.boss.sprite, zone: z.id, boss: true, rarity: ZONE_RARITY[z.id], blurb: `Boss of ${z.name}.` },
]);

/** The weekly raid bosses can also become pets — a rare reward for raid damage (strongest pets). */
export const RAID_PET_ZONE = 6;
PETS.push(...RAID_BOSSES.map((b) => ({ id: `raid-${b.id}`, name: b.name, sprite: b.sprite, zone: RAID_PET_ZONE, boss: true, rarity: "mythic" as Tier, blurb: "A raid boss that chose you. Rare reward for raid damage." })));

/** Event raid rewards (e.g. Venom for Carnage): the strongest pets, and they hit bosses extra hard. */
export const EVENT_PET_ZONE = 8;
PETS.push(...EVENT_BOSSES.map((b) => ({ id: b.rewardPet.id, name: b.rewardPet.name, sprite: b.rewardPet.sprite, zone: EVENT_PET_ZONE, boss: true, rarity: "mythic" as Tier, blurb: b.rewardPet.blurb, bossStrike: 1.5 })));

export const PET_BY_ID: Record<string, PetDef> = Object.fromEntries(PETS.map((p) => [p.id, p]));

/**
 * Pet rarity: every capture rolls one (Common 50% … Mythic 1%). Beating a monster you already own can upgrade
 * it to a rarer roll. A rarer pet hits harder and adds more HP.
 */
export type PetGrade = "common" | "uncommon" | "rare" | "epic" | "legendary" | "mythic";
export const PET_GRADES: { id: PetGrade; label: string; icon: string; mult: number; chance: number; color: string }[] = [
  { id: "common", label: "Common", icon: TIER_BY_ID.common.glyph, mult: 1, chance: 0.5, color: TIER_BY_ID.common.color },
  { id: "uncommon", label: "Uncommon", icon: TIER_BY_ID.uncommon.glyph, mult: 1.15, chance: 0.285, color: TIER_BY_ID.uncommon.color },
  { id: "rare", label: "Rare", icon: TIER_BY_ID.rare.glyph, mult: 1.3, chance: 0.13, color: TIER_BY_ID.rare.color },
  { id: "epic", label: "Epic", icon: TIER_BY_ID.epic.glyph, mult: 1.5, chance: 0.05, color: TIER_BY_ID.epic.color },
  { id: "legendary", label: "Legendary", icon: TIER_BY_ID.legendary.glyph, mult: 1.8, chance: 0.025, color: TIER_BY_ID.legendary.color },
  { id: "mythic", label: "Mythic", icon: TIER_BY_ID.mythic.glyph, mult: 2.3, chance: 0.01, color: TIER_BY_ID.mythic.color },
];
export const PET_GRADE_BY_ID = Object.fromEntries(PET_GRADES.map((g) => [g.id, g])) as Record<PetGrade, (typeof PET_GRADES)[number]>;
export const gradeRank = (g: PetGrade) => PET_GRADES.findIndex((x) => x.id === g);
export const isPetGrade = (g: unknown): g is PetGrade => typeof g === "string" && g in PET_GRADE_BY_ID;
/** Older grade names (before rarities) map onto the new scale. */
const LEGACY_GRADES: Record<string, PetGrade> = { normal: "common", shiny: "rare", alpha: "epic", prismatic: "legendary" };
export const toPetGrade = (g: unknown): PetGrade => (isPetGrade(g) ? g : (typeof g === "string" && LEGACY_GRADES[g]) || "common");

export function rollPetGrade(rand: () => number = Math.random): PetGrade {
  let r = rand();
  for (let i = PET_GRADES.length - 1; i > 0; i--) {
    if (r < PET_GRADES[i].chance) return PET_GRADES[i].id;
    r -= PET_GRADES[i].chance;
  }
  return "common";
}

/** Pet strike (× hero attack, every turn) and passive max HP, by zone and grade; bosses hit harder. */
export function petPower(p: Pick<PetDef, "zone" | "boss">, grade: PetGrade = "common"): { strike: number; hpPct: number } {
  const m = PET_GRADE_BY_ID[grade]?.mult ?? 1;
  return { strike: (0.1 + 0.035 * (p.zone - 1) + (p.boss ? 0.06 : 0)) * m, hpPct: (0.01 * p.zone + (p.boss ? 0.02 : 0)) * m };
}

/** A party entry is "<petId>" or "<petId>@<grade>". */
export function parsePartyEntry(entry: string): { id: string; grade: PetGrade } {
  const [id, g] = entry.split("@");
  return { id, grade: toPetGrade(g) };
}
export const partyEntry = (id: string, grade: PetGrade) => (grade === "common" ? id : `${id}@${grade}`);
