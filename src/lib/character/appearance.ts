import { z } from "zod";
import { ALL_RACE_IDS, DEFAULT_RACE, RACE_IDS, RACES, type RaceId } from "./races";

/**
 * Appearance options. Sprite sheets are drawn with "key colors" that the paper doll swaps at runtime
 * for the chosen palette, so one sheet serves every skin/hair/eye color.
 */

export const KEY_COLORS = {
  skin: ["#ff80ff", "#ff40ff", "#c000c0"], // highlight, base, shade
  hair: ["#80ffff", "#00e0e0", "#008080"],
  eye: ["#00ff00"],
} as const;

export const SKIN_TONES: { name: string; colors: [string, string, string] }[] = [
  { name: "Porcelain", colors: ["#ffe6d5", "#f6cdb2", "#d9a58a"] },
  { name: "Peach", colors: ["#ffd9b8", "#f0b98e", "#cf8f66"] },
  { name: "Sand", colors: ["#f5cf9f", "#dcab74", "#b8834f"] },
  { name: "Honey", colors: ["#e8b582", "#c98f5a", "#a06a3a"] },
  { name: "Bronze", colors: ["#c98f5f", "#a8703f", "#7d4f28"] },
  { name: "Umber", colors: ["#9c6a45", "#7b4e2f", "#57341c"] },
  { name: "Ebony", colors: ["#714a33", "#553522", "#3a2214"] },
  { name: "Moss (fae)", colors: ["#a9d49a", "#83b373", "#5c8a50"] },
  // race tones
  { name: "Orc Green", colors: ["#9fd47a", "#6fa84e", "#477a33"] },
  { name: "Orc Olive", colors: ["#b4c27a", "#8a9850", "#5f6a33"] },
  { name: "Goblin Lime", colors: ["#c8e68a", "#9cc85a", "#6a9636"] },
  { name: "Goblin Sage", colors: ["#a6c79a", "#7ba070", "#53744a"] },
  { name: "Undead Pale", colors: ["#d8dde6", "#aab3c2", "#7a8496"] },
  { name: "Undead Ashen", colors: ["#b8c2b0", "#8e9a88", "#646f60"] },
  // Creator race only (index 14)
  { name: "Creator Blue", colors: ["#8fe3ff", "#3fb0ff", "#1f6fe0"] },
];

export const HAIR_COLORS: { name: string; colors: [string, string, string] }[] = [
  { name: "Raven", colors: ["#4a4a5e", "#2a2a38", "#15151e"] },
  { name: "Chestnut", colors: ["#a8683a", "#7a4523", "#4f2a13"] },
  { name: "Auburn", colors: ["#d1603a", "#a33f22", "#6e2614"] },
  { name: "Blonde", colors: ["#ffe9a0", "#e8c25e", "#b08f34"] },
  { name: "Platinum", colors: ["#ffffff", "#dcdce8", "#a6a6ba"] },
  { name: "Ash", colors: ["#b0aaa0", "#857f75", "#5b564e"] },
  { name: "Ginger", colors: ["#ffa65c", "#e57a2e", "#ad5419"] },
  { name: "Crimson", colors: ["#ff5c6e", "#d42a45", "#8c1730"] },
  { name: "Violet", colors: ["#c99bff", "#9b5ce6", "#6532a6"] },
  { name: "Azure", colors: ["#8fd3ff", "#3f9bff", "#1f5fb8"] },
  { name: "Mint", colors: ["#a8ffd6", "#4fdca0", "#22946a"] },
  { name: "Rose", colors: ["#ffc2e0", "#f08fbf", "#b85688"] },
];

export const EYE_COLORS: { name: string; color: string }[] = [
  { name: "Brown", color: "#6b3e1f" },
  { name: "Hazel", color: "#8a6a2a" },
  { name: "Green", color: "#2f9e4a" },
  { name: "Blue", color: "#2f6fe0" },
  { name: "Grey", color: "#7d8796" },
  { name: "Amber", color: "#e09a1f" },
  { name: "Violet", color: "#8e44d6" },
  { name: "Crimson", color: "#d42a45" },
];

export const FACES = ["Calm", "Grin", "Fierce", "Freckled", "Scarred", "Bearded"] as const;
export const HAIR_STYLES = ["Short", "Spiky", "Long", "Ponytail", "Mohawk", "Bob", "Shaved", "Twin Tails", "Messy", "Topknot"] as const;
export const BODY_TYPES = ["Lean", "Sturdy"] as const;

export const appearanceSchema = z.object({
  bodyType: z.number().int().min(0).max(BODY_TYPES.length - 1),
  skinTone: z.number().int().min(0).max(SKIN_TONES.length - 1),
  face: z.number().int().min(0).max(FACES.length - 1),
  hairStyle: z.number().int().min(0).max(HAIR_STYLES.length - 1),
  hairColor: z.number().int().min(0).max(HAIR_COLORS.length - 1),
  eyeColor: z.number().int().min(0).max(EYE_COLORS.length - 1),
  race: z.enum(ALL_RACE_IDS).default(DEFAULT_RACE),
});
export type Appearance = z.infer<typeof appearanceSchema>;

export const DEFAULT_APPEARANCE: Appearance = { bodyType: 0, skinTone: 1, face: 0, hairStyle: 0, hairColor: 1, eyeColor: 0, race: DEFAULT_RACE };

export function randomAppearance(rand: () => number = Math.random, race?: RaceId): Appearance {
  const pick = (n: number) => Math.floor(rand() * n);
  const r = race ?? RACE_IDS[pick(RACE_IDS.length)];
  const tones = RACES[r].skinTones;
  return {
    race: r,
    bodyType: pick(BODY_TYPES.length),
    skinTone: tones[pick(tones.length)],
    face: pick(FACES.length),
    hairStyle: pick(HAIR_STYLES.length),
    hairColor: pick(HAIR_COLORS.length),
    eyeColor: pick(EYE_COLORS.length),
  };
}

export function parseAppearance(raw: unknown): Appearance {
  const r = appearanceSchema.safeParse(raw);
  return r.success ? r.data : DEFAULT_APPEARANCE;
}
