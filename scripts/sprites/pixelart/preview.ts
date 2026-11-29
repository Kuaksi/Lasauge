/**
 * Preview one hand-authored sprite: writes a ×4 PNG of all 4 frames on a stone-colored background.
 *   pnpm tsx scripts/sprites/pixelart/preview.ts <id> <out.png>
 */
import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";
import { renderSheet, validateSprite } from "./render";
import type { MatrixSprite } from "./types";

const [id, out] = process.argv.slice(2);
const file = id.includes("/") ? path.resolve(id) : path.resolve(__dirname, "monsters", `${id}.ts`);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const mod = require(file) as { sprite: MatrixSprite };
const errs = validateSprite(mod.sprite);
if (errs.length) {
  console.error(errs.slice(0, 30).join("\n"));
  process.exit(1);
}
const sheet = renderSheet(mod.sprite);
const SCALE = 4;
const png = new PNG({ width: sheet.width * SCALE, height: sheet.height * SCALE });
for (let y = 0; y < png.height; y++)
  for (let x = 0; x < png.width; x++) {
    const p = sheet.get(Math.floor(x / SCALE), Math.floor(y / SCALE));
    const bg = (Math.floor(x / 64) + Math.floor(y / 64)) % 2 ? [128, 124, 108] : [140, 136, 118];
    const a = p[3] / 255;
    const i = (y * png.width + x) * 4;
    for (let k = 0; k < 3; k++) png.data[i + k] = Math.round(p[k] * a + bg[k] * (1 - a));
    png.data[i + 3] = 255;
  }
fs.writeFileSync(out, PNG.sync.write(png));
console.log(`ok: ${id} → ${out}`);
