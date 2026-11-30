import type { Tier } from "./config";
import { TIERS } from "./config";

/**
 * Collectible pets, unlocked through the daily questions. The active pet fights beside the hero every turn
 * (all classes) and gives a small passive bonus. Sprites reuse the hand-drawn monster art.
 */
export interface PetDef {
  id: string;
  name: string;
  sprite: string;
  rarity: Tier;
  blurb: string;
}

export const PETS: PetDef[] = [
  { id: "pocket-slime", name: "Pocket Slime", sprite: "slime-green", rarity: "common", blurb: "Wobbles loyally. Mostly harmless." },
  { id: "pixel-rat", name: "Pixel Rat", sprite: "beast-rat", rarity: "common", blurb: "Nibbles cables and ankles." },
  { id: "bit-bee", name: "Bit Bee", sprite: "flyer-bee", rarity: "uncommon", blurb: "Buzzes at 8 bits per second." },
  { id: "dust-mole", name: "Dust Mole", sprite: "beast-mole", rarity: "uncommon", blurb: "Digs up trouble." },
  { id: "static-pup", name: "Static Pup", sprite: "beast-wolf", rarity: "rare", blurb: "Its fur crackles when it's happy." },
  { id: "lag-bat", name: "Lag Bat", sprite: "flyer-bat", rarity: "rare", blurb: "Arrives one frame late. Every time." },
  { id: "glitch-sprite", name: "Glitch Sprite", sprite: "flyer-sprite", rarity: "epic", blurb: "Exists in two places at once." },
  { id: "crystal-crab", name: "Crystal Crab", sprite: "golem-crab", rarity: "epic", blurb: "Sideways, but in style." },
  { id: "wisp", name: "Lost Wisp", sprite: "flyer-wraith", rarity: "legendary", blurb: "A friendly ghost from the respawn ruins." },
  { id: "bark-buddy", name: "Bark Buddy", sprite: "golem-bark", rarity: "legendary", blurb: "A sapling of the Corrupted Elder — the good kind." },
  { id: "baby-gloop", name: "Baby Gloop", sprite: "slime-king", rarity: "mythic", blurb: "Heir to the Gloop throne. Already wears the crown." },
  { id: "wyrmling", name: "Wyrmling", sprite: "wyrm-lag", rarity: "mythic", blurb: "A baby Lag Wyrm. Its sneezes are on fire." },
];

export const PET_BY_ID: Record<string, PetDef> = Object.fromEntries(PETS.map((p) => [p.id, p]));

/** Pet strike strength (× hero attack) and passive bonuses by rarity. */
export const PET_POWER: Record<Tier, { strike: number; hpPct: number; crit: number }> = {
  common: { strike: 0.15, hpPct: 0.02, crit: 0 },
  uncommon: { strike: 0.2, hpPct: 0.03, crit: 0.5 },
  rare: { strike: 0.26, hpPct: 0.05, crit: 1 },
  epic: { strike: 0.32, hpPct: 0.07, crit: 1.5 },
  legendary: { strike: 0.38, hpPct: 0.09, crit: 2 },
  mythic: { strike: 0.45, hpPct: 0.12, crit: 3 },
  lasauge: { strike: 0.45, hpPct: 0.12, crit: 3 },
};

/** Chance that a correct daily answer of this rarity finds a pet egg. */
export const EGG_CHANCE: Record<Tier, number> = { common: 0, uncommon: 0.03, rare: 0.06, epic: 0.12, legendary: 0.2, mythic: 0.35, lasauge: 0.35 };

/** Pet rarity odds (%) from an egg, by the answer rarity that found it. Mythic pets stay super rare. */
export const PET_DROP: Record<Tier, Record<Tier, number>> = {
  common: { common: 100, uncommon: 0, rare: 0, epic: 0, legendary: 0, mythic: 0, lasauge: 0 },
  uncommon: { common: 60, uncommon: 35, rare: 5, epic: 0, legendary: 0, mythic: 0, lasauge: 0 },
  rare: { common: 35, uncommon: 40, rare: 20, epic: 5, legendary: 0, mythic: 0, lasauge: 0 },
  epic: { common: 15, uncommon: 30, rare: 35, epic: 17, legendary: 3, mythic: 0, lasauge: 0 },
  legendary: { common: 0, uncommon: 20, rare: 35, epic: 30, legendary: 14, mythic: 1, lasauge: 0 },
  mythic: { common: 0, uncommon: 0, rare: 30, epic: 40, legendary: 25, mythic: 5, lasauge: 0 },
  lasauge: { common: 0, uncommon: 0, rare: 30, epic: 40, legendary: 25, mythic: 5, lasauge: 0 },
};

/** Essence for hatching a pet you already own. */
export const DUPLICATE_PET_ESSENCE: Record<Tier, number> = { common: 20, uncommon: 35, rare: 60, epic: 100, legendary: 180, mythic: 400, lasauge: 400 };

export function rollPet(answerTier: Tier, rand: () => number = Math.random): PetDef | null {
  if (rand() >= EGG_CHANCE[answerTier]) return null;
  return hatch(answerTier, rand);
}

export function hatch(answerTier: Tier, rand: () => number = Math.random): PetDef {
  let r = rand() * 100;
  let rarity: Tier = "common";
  for (const t of TIERS) {
    r -= PET_DROP[answerTier][t];
    if (r < 0) {
      rarity = t;
      break;
    }
  }
  const pool = PETS.filter((p) => p.rarity === rarity);
  return pool[Math.floor(rand() * pool.length)];
}
