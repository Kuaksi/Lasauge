import type { Tier } from "./config";
import { ZONES } from "@/lib/combat/stages";
import { RAID_BOSSES } from "@/lib/raid/config";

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

export const PET_BY_ID: Record<string, PetDef> = Object.fromEntries(PETS.map((p) => [p.id, p]));

/**
 * Pet grades: every capture rolls one. Beating a monster you already own can upgrade it to a better grade.
 * A higher grade multiplies the pet's strike and HP bonus.
 */
export type PetGrade = "normal" | "shiny" | "alpha" | "prismatic";
export const PET_GRADES: { id: PetGrade; label: string; icon: string; mult: number; chance: number; color: string }[] = [
  { id: "normal", label: "Normal", icon: "", mult: 1, chance: 0.78, color: "#c9c3b6" },
  { id: "shiny", label: "Shiny", icon: "✨", mult: 1.35, chance: 0.15, color: "#7fe9ff" },
  { id: "alpha", label: "Alpha", icon: "⚡", mult: 1.75, chance: 0.06, color: "#ffb02e" },
  { id: "prismatic", label: "Prismatic", icon: "🌈", mult: 2.5, chance: 0.01, color: "#ff6fd8" },
];
export const PET_GRADE_BY_ID = Object.fromEntries(PET_GRADES.map((g) => [g.id, g])) as Record<PetGrade, (typeof PET_GRADES)[number]>;
export const gradeRank = (g: PetGrade) => PET_GRADES.findIndex((x) => x.id === g);
export const isPetGrade = (g: unknown): g is PetGrade => typeof g === "string" && g in PET_GRADE_BY_ID;

export function rollPetGrade(rand: () => number = Math.random): PetGrade {
  let r = rand();
  for (let i = PET_GRADES.length - 1; i > 0; i--) {
    if (r < PET_GRADES[i].chance) return PET_GRADES[i].id;
    r -= PET_GRADES[i].chance;
  }
  return "normal";
}

/** Pet strike (× hero attack, every turn) and passive max HP, by zone and grade; bosses hit harder. */
export function petPower(p: Pick<PetDef, "zone" | "boss">, grade: PetGrade = "normal"): { strike: number; hpPct: number } {
  const m = PET_GRADE_BY_ID[grade]?.mult ?? 1;
  return { strike: (0.1 + 0.035 * (p.zone - 1) + (p.boss ? 0.06 : 0)) * m, hpPct: (0.01 * p.zone + (p.boss ? 0.02 : 0)) * m };
}

/** A party entry is "<petId>" or "<petId>@<grade>". */
export function parsePartyEntry(entry: string): { id: string; grade: PetGrade } {
  const [id, g] = entry.split("@");
  return { id, grade: isPetGrade(g) ? g : "normal" };
}
export const partyEntry = (id: string, grade: PetGrade) => (grade === "normal" ? id : `${id}@${grade}`);
