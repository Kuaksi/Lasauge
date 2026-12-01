/**
 * Hero paper-doll sprite sheet layout (shared by the generator and the renderer).
 *
 * Chibi proportions (~2.3 heads tall). Every sheet is a single row of FRAME×FRAME frames, one per pose in POSES (face sheets have a
 * second row with eyes closed for blinking; hair sheets have row 0 = back hair, row 1 = bangs/front). Characters face RIGHT; the renderer mirrors for left.
 * Skin / hair / eye pixels use the KEY_COLORS from appearance.ts and are palette-swapped at runtime.
 *
 * Layer order (back → front):
 *   hair(back) → cape → body → face → hair(front) → pants → boots → chest → belt → gloves → helmet → off-hand → weapon → amulet (+ glow)
 * (rings have no sprite layer; they show through the aura)
 *
 * Drop-in final art just needs the same file names, frame size and pose order.
 */
import type { ArmorFamily, ClassId } from "@/lib/character/classes";
import type { Slot, Tier } from "@/lib/game/config";

export const FRAME = 64;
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

/** "side" = facing right with all poses (battle); "front" = facing the viewer, 4 idle frames (hub, Hero, Bag). */
/** "back" is built from the front art at compose time (head shows hair, no face, mirrored). */
export type HeroView = "side" | "front" | "back";
export const FRONT_FRAMES = 4;
const base = (view: HeroView) => (view === "side" ? "/sprites/hero/" : "/sprites/hero/front/");

export const heroSheet = {
  body: (bodyType: number, view: HeroView = "side") => `${base(view)}body-${bodyType}.png`,
  face: (face: number, view: HeroView = "side") => `${base(view)}face-${face}.png`,
  hair: (style: number, view: HeroView = "side") => `${base(view)}hair-${style}.png`,
  armor: (slot: "chest" | "helmet" | "pants" | "cape" | "gloves" | "boots" | "belt", family: ArmorFamily, tier: Tier, view: HeroView = "side") => `${base(view)}${slot}-${family}-${tier}.png`,
  weapon: (cls: ClassId, tier: Tier, view: HeroView = "side") => `${base(view)}weapon-${cls}-${tier}.png`,
  offhand: (cls: ClassId, tier: Tier, view: HeroView = "side") => `${base(view)}offhand-${cls}-${tier}.png`,
  amulet: (tier: Tier, view: HeroView = "side") => `${base(view)}amulet-${tier}.png`,
  unique: (id: string, view: HeroView = "side") => `${base(view)}unique-${id}.png`,
  race: (race: string, view: HeroView = "side") => `${base(view)}race-${race}.png`,
};

/** 16×16 item icon for a slot/tier (variant = class for weapon/off-hand, armor family for armor). */
export function itemIconUrl(slot: Slot, tier: Tier, cls: ClassId): string {
  if (slot === "weapon" || slot === "offhand") return `/sprites/icons/${slot}-${cls}-${tier}.png`;
  if (slot === "amulet" || slot === "ring") return `/sprites/icons/${slot}-any-${tier}.png`;
  return `/sprites/icons/${slot}-${ARMOR_FAMILY_BY_CLASS[cls]}-${tier}.png`;
}

/** What an equipped slot looks like: its tier, or `<tier>@<uniqueId>` for a one-of-a-kind item (Mythic / LASAUGE!). */
export type GearKey = Tier | `${Tier}@${string}`;
export type EquippedTiers = Partial<Record<Slot, GearKey>>;
export const gearTier = (k: GearKey): Tier => k.split("@")[0] as Tier;
export const gearUnique = (k: GearKey | undefined): string | null => (k && k.includes("@") ? k.split("@")[1] : null);
