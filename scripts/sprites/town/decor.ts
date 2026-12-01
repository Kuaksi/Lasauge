/** Town decorations (trees, lamps, fountain…). (x, y) = top-left in pixels; sizes from DECOR_SIZE. PLACEHOLDER art. */
import type { PixBuf } from "../../../src/lib/sprites/pixbuf";
import { DECOR_SIZE, TILE, type DecorKind } from "../../../src/lib/town/layout";

const flat = (kind: DecorKind, c: string) => (b: PixBuf, x: number, y: number) => {
  const z = DECOR_SIZE[kind];
  b.rect(x + 1, y + 1, z.w * TILE - 2, z.h * TILE - 2, c);
};

export const DECOR_ART: Record<DecorKind, (b: PixBuf, x: number, y: number) => void> = {
  tree: flat("tree", "#2f7a3a"), pine: flat("pine", "#1f5a3a"), palm: flat("palm", "#3f9a4a"), bush: flat("bush", "#3f8a3a"),
  fountain: flat("fountain", "#9fc8e8"), lamp: flat("lamp", "#3a3a44"), bench: flat("bench", "#8a5a34"), flowers: flat("flowers", "#e85a8a"),
  well: flat("well", "#8a8a96"), statue: flat("statue", "#b0b0bc"), crates: flat("crates", "#a0703a"),
};
