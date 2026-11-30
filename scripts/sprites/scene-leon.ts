/** León town-square background (hand-drawn rows in pixelart/scenes/leon.ts) → scenes/leon.png at 1×. */
import fs from "node:fs";
import path from "node:path";
import { PixBuf, hex } from "../../src/lib/sprites/pixbuf";

export function buildLeonScene(): Record<string, PixBuf> {
  const file = path.resolve(__dirname, "pixelart/scenes/leon.ts");
  if (!fs.existsSync(file)) return {};
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { scene } = require(file) as { scene: { palette: Record<string, string>; rows: string[] } };
  const out = new PixBuf(scene.rows[0].length, scene.rows.length);
  scene.rows.forEach((r, y) => [...r].forEach((ch, x) => scene.palette[ch] && out.set(x, y, hex(scene.palette[ch]))));
  return { "scenes/leon.png": out };
}
