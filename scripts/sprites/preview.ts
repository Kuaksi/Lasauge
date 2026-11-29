/** Dev helper: composite a few heroes into one scaled PNG to eyeball the art. */
import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";
import { EYE_COLORS, HAIR_COLORS, KEY_COLORS, SKIN_TONES } from "../../src/lib/character/appearance";
import { FRAME } from "../../src/lib/sprites/hero-manifest";

const dir = path.resolve(__dirname, "../../public/sprites");
const load = (rel: string) => PNG.sync.read(fs.readFileSync(path.join(dir, rel)));
const out = process.argv[2];
const SCALE = 3;
type Combo = { body: number; face: number; hair: number; skin: number; hc: number; eye: number; fam: string; cls: string; tier: string; pose: number };
const combos: Combo[] = JSON.parse(process.argv[3]);
const W = combos.length * FRAME * SCALE;
const img = new PNG({ width: W, height: FRAME * SCALE });
for (let i = 0; i < img.data.length; i += 4) { img.data[i] = 40; img.data[i + 1] = 36; img.data[i + 2] = 51; img.data[i + 3] = 255; }
const hex = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
combos.forEach((c, ci) => {
  const swap = new Map<string, number[]>();
  KEY_COLORS.skin.forEach((k, i) => swap.set(hex(k).join(), hex(SKIN_TONES[c.skin].colors[i])));
  KEY_COLORS.hair.forEach((k, i) => swap.set(hex(k).join(), hex(HAIR_COLORS[c.hc].colors[i])));
  swap.set(hex(KEY_COLORS.eye[0]).join(), hex(EYE_COLORS[c.eye].color));
  const layers: (string | [string, number])[] = [[`hero/hair-${c.hair}.png`, 0], `hero/body-${c.body}.png`, `hero/face-${c.face}.png`, [`hero/hair-${c.hair}.png`, 1]];
  if (c.tier !== "none") {
    layers.splice(1, 0, `hero/cape-${c.fam}-${c.tier}.png`);
    layers.push(`hero/pants-${c.fam}-${c.tier}.png`, `hero/boots-${c.fam}-${c.tier}.png`, `hero/chest-${c.fam}-${c.tier}.png`, `hero/belt-${c.fam}-${c.tier}.png`, `hero/gloves-${c.fam}-${c.tier}.png`, `hero/helmet-${c.fam}-${c.tier}.png`, `hero/offhand-${c.cls}-${c.tier}.png`, `hero/weapon-${c.cls}-${c.tier}.png`, `hero/amulet-${c.tier}.png`);
  }
  for (const entry of layers) {
    const [l, row] = typeof entry === "string" ? [entry, 0] : entry;
    const png = load(l);
    for (let y = 0; y < FRAME; y++) for (let x = 0; x < FRAME; x++) {
      const si = ((y + row * FRAME) * png.width + c.pose * FRAME + x) * 4;
      const a = png.data[si + 3];
      if (!a) continue;
      let rgb = [png.data[si], png.data[si + 1], png.data[si + 2]];
      rgb = swap.get(rgb.join()) ?? rgb;
      for (let sy = 0; sy < SCALE; sy++) for (let sx = 0; sx < SCALE; sx++) {
        const di = ((y * SCALE + sy) * W + (ci * FRAME + x) * SCALE + sx) * 4;
        const al = a / 255;
        for (let k = 0; k < 3; k++) img.data[di + k] = Math.round(rgb[k] * al + img.data[di + k] * (1 - al));
      }
    }
  }
});
fs.writeFileSync(out, PNG.sync.write(img));
