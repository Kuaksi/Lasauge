import type { ClassId } from "./classes";
import type { RaceId } from "./races";

/**
 * Special hits: every class strikes the raid boss its own way, and every race adds its own flourish.
 * Looks only: damage comes from how rare your answer is, nothing else.
 */
export type ClassFx = "slam" | "shadow" | "fireball" | "lightning" | "volley" | "genesis";
export interface ClassSpecial { name: string; icon: string; fx: ClassFx; blurb: string; color: string }
export const CLASS_SPECIALS: Record<ClassId, ClassSpecial> = {
  warrior: { name: "Earthshaker Slam", icon: "🛡", fx: "slam", blurb: "leaps high and slams down: the ground cracks in a shockwave", color: "#ffb347" },
  rogue: { name: "Shadowstep", icon: "🗡", fx: "shadow", blurb: "vanishes in smoke and reappears behind the boss with a double slash", color: "#b07cff" },
  wizard: { name: "Fireball", icon: "🔥", fx: "fireball", blurb: "hurls a roaring fireball that explodes on impact", color: "#ff7a2e" },
  shaman: { name: "Thunder Call", icon: "⚡", fx: "lightning", blurb: "calls a bolt of lightning down from the sky", color: "#7fe9ff" },
  hunter: { name: "Arrow Volley", icon: "🏹", fx: "volley", blurb: "looses three arrows in a row while your pet pounces", color: "#9fe870" },
};

export interface RaceFlourish { name: string; emoji: string; color: string; blurb: string }
export const RACE_FLOURISHES: Record<RaceId, RaceFlourish> = {
  human: { name: "Rallying Cry", emoji: "📯", color: "#ffd23f", blurb: "golden sparks of courage" },
  elf: { name: "Moonfire", emoji: "🌙", color: "#c9d8ff", blurb: "silver moonlight and falling leaves" },
  dwarf: { name: "Stonebreaker", emoji: "🪨", color: "#c8a27a", blurb: "chunks of rock fly everywhere" },
  orc: { name: "Bloodrage", emoji: "🩸", color: "#ff4a4a", blurb: "a furious red roar" },
  gnome: { name: "Gizmo Boost", emoji: "⚙️", color: "#9fe0ff", blurb: "gears and springs pop out" },
  goblin: { name: "Bomb Bonus", emoji: "💣", color: "#ffb000", blurb: "a little bomb goes BOOM" },
  undead: { name: "Plague Touch", emoji: "☠️", color: "#8dff6a", blurb: "green plague skulls" },
  halfling: { name: "Lucky Clover", emoji: "🍀", color: "#6fe36f", blurb: "four-leaf clovers everywhere" },
  creator: { name: "Starfall", emoji: "🌟", color: "#7fb8ff", blurb: "a burst of new stars" },
};

/**
 * The Creator doesn't use a class special: they rewrite the world. Space opens up, three little worlds orbit
 * them, a pillar of light comes down and the target gets edited out of reality.
 */
export const CREATOR_SPECIAL: ClassSpecial = {
  name: "Genesis",
  icon: "✨",
  fx: "genesis",
  blurb: "opens up the cosmos, sends three worlds crashing down and rewrites the target with a pillar of light",
  color: "#ffe9a8",
};

/** The special hit a hero uses: their class's, or Genesis for the Creator. */
export function specialFor(cls: ClassId, race: RaceId | string): ClassSpecial {
  return race === "creator" ? CREATOR_SPECIAL : CLASS_SPECIALS[cls];
}
