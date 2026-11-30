/** Hand-drawn scene backgrounds (pixelart/scenes/<name>.ts exporting `scene`) → scenes/<name>.png at 1×. */
import fs from "node:fs";
import path from "node:path";
import { PixBuf, hex } from "../../src/lib/sprites/pixbuf";

export function buildLeonScene(): Record<string, PixBuf> {
  const dir = path.resolve(__dirname, "pixelart/scenes");
  if (!fs.existsSync(dir)) return {};
  const out: Record<string, PixBuf> = {};
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".ts"))) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { scene } = require(path.join(dir, f)) as { scene?: { palette: Record<string, string>; rows: string[] } };
    if (!scene) continue;
    const buf = new PixBuf(scene.rows[0].length, scene.rows.length);
    scene.rows.forEach((r, y) => [...r].forEach((ch, x) => scene.palette[ch] && buf.set(x, y, hex(scene.palette[ch]))));
    out[`scenes/${f.replace(/\.ts$/, "")}.png`] = buf;
  }
  return out;
}
