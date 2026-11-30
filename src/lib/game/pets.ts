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

/** Pet strike (× hero attack, every turn) and passive max HP, by zone; bosses hit harder. */
export function petPower(p: Pick<PetDef, "zone" | "boss">): { strike: number; hpPct: number } {
  return { strike: 0.1 + 0.035 * (p.zone - 1) + (p.boss ? 0.06 : 0), hpPct: 0.01 * p.zone + (p.boss ? 0.02 : 0) };
}
