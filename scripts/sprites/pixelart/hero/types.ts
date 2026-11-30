/**
 * Hand-authored 32×32 hero paper-doll layers in STYLE B (cute cozy chibi, chosen by the player),
 * drawn 1:1 inside the game's 64×64 frames (feet on frame row 61). Side view faces RIGHT. Rows are strings of exactly 32 chars; '.' = transparent.
 *
 * Key colors (palette-swapped at runtime — use these exact hexes in `palette`):
 *   skin  #ff80ff (highlight) #ff40ff (base) #c000c0 (shade)
 *   hair  #80ffff (highlight) #00e0e0 (base) #008080 (shade)
 *   eyes  #00ff00
 * Tier-colored gear: use the digit keys 1–5 WITHOUT putting them in `palette`; the build fills them per tier:
 *   '1' main, '2' light/highlight, '3' dark/shadow, '4' trim (gold/silver), '5' gem/glow
 */
export type PoseKey = "idle" | "attack" | "cast" | "hurt";
export const POSE_KEYS: PoseKey[] = ["idle", "attack", "cast", "hurt"];

export interface Anchors {
  /** offset of the head vs. idle (head-only layers — face, hair, helmet — are drawn once and shifted) */
  head: [number, number];
  frontHand: [number, number];
  backHand: [number, number];
}

export interface PosedLayer {
  palette: Record<string, string>;
  /** one 48×48 frame per pose */
  poses: Record<PoseKey, string[]>;
}

export interface HeadLayer {
  palette: Record<string, string>;
  /** drawn once in the idle head position; the build shifts it by anchors[pose].head */
  rows: string[];
  /** optional second row set (face: eyes closed / hair: front bangs drawn over the face) */
  rows2?: string[];
}

/**
 * FRONT VIEW (hub / Hero / Bag screens): the hero faces the viewer. One idle frame per layer, authored on the same
 * 48×48 grid and placed the same way in the 64×64 frame; the build derives 4 breathing frames.
 * rows2 = second row set (face: blink / hair: front bangs over the face).
 */
export interface FrontLayer {
  palette: Record<string, string>;
  rows: string[];
  rows2?: string[];
}

/**
 * Detail grades: gear may be authored as an array of 4 grades instead of one layer, each MORE detailed than the last.
 *   [0] common + uncommon   [1] rare   [2] epic   [3] legendary + mythic
 */
export type Graded<T> = T | [T, T, T, T];
