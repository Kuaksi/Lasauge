/**
 * Hero paper-doll sprite sheet layout (shared by the generator and the renderer).
 *
 * Every sheet is a single row of FRAME×FRAME frames, one per pose in POSES (face sheets have a
 * second row with eyes closed for blinking). Characters face RIGHT; the renderer mirrors for left.
 * Skin / hair / eye pixels use the KEY_COLORS from appearance.ts and are palette-swapped at runtime.
 *
 * Layer order (back → front):
 *   body → face → hair → pants → chest → helmet → weapon → amulet (+ glow)
 *
 * Drop-in final art just needs the same file names, frame size and pose order.
 */
import type { ArmorFamily, ClassId } from "@/lib/character/classes";
import type { Slot, Tier } from "@/lib/game/config";

export const FRAME = 48;
export const POSES = ["idle0", "idle1", "idle2", "idle3", "attack0", "attack1", "attack2", "cast0", "cast1", "hurt"] as const;
export type PoseName = (typeof POSES)[number];
export const POSE_INDEX: Record<PoseName, number> = Object.fromEntries(POSES.map((p, i) => [p, i])) as Record<PoseName, number>;

export const ARMOR_FAMILY_BY_CLASS: Record<ClassId, ArmorFamily> = {
  wizard: "cloth",
  shaman: "cloth",
  rogue: "leather",
  hunter: "leather",
  warrior: "plate",
};

export const heroSheet = {
  body: (bodyType: number) => `/sprites/hero/body-${bodyType}.png`,
  face: (face: number) => `/sprites/hero/face-${face}.png`,
  hair: (style: number) => `/sprites/hero/hair-${style}.png`,
  armor: (slot: "chest" | "helmet" | "pants", family: ArmorFamily, tier: Tier) => `/sprites/hero/${slot}-${family}-${tier}.png`,
  weapon: (cls: ClassId, tier: Tier) => `/sprites/hero/weapon-${cls}-${tier}.png`,
  amulet: (tier: Tier) => `/sprites/hero/amulet-${tier}.png`,
};

/** 16×16 item icon for a slot/tier (variant = class for weapon/off-hand, armor family for armor). */
export function itemIconUrl(slot: Slot, tier: Tier, cls: ClassId): string {
  if (slot === "weapon" || slot === "offhand") return `/sprites/icons/${slot}-${cls}-${tier}.png`;
  if (slot === "amulet" || slot === "ring") return `/sprites/icons/${slot}-any-${tier}.png`;
  return `/sprites/icons/${slot}-${ARMOR_FAMILY_BY_CLASS[cls]}-${tier}.png`;
}

export type EquippedTiers = Partial<Record<Slot, Tier>>;
