/**
 * Hand-authored pixel-art sprites as character matrices.
 * Each row is a string of exactly `size` characters; each character is a palette key ('.' = transparent).
 * Monsters face LEFT (toward the hero) in a top-down 3/4 RPG view.
 */
export interface MatrixSprite {
  id: string;
  /** 32 for regular monsters, 96 for bosses */
  size: 32 | 48 | 64 | 96;
  /** char → "#rrggbb". Use 4-tone hue-shifted ramps per material (outline, shadow, base, highlight). */
  palette: Record<string, string>;
  /** Palette keys that glow (eyes, fire, runes): the renderer adds a soft halo around them. */
  glow?: string[];
  frames: {
    /** resting pose */
    idle: string[];
    /** strike / cast pose */
    attack: string[];
    /** optional second idle frame; if omitted the renderer derives a 1-px breathing bob */
    idle2?: string[];
  };
}
