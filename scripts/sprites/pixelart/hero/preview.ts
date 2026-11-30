/** Preview a composited 32×32 hero (all 4 poses, ×6) from whatever layer files exist. */
import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";
import { PixBuf } from "../../../../src/lib/sprites/pixbuf";
import { HAIR_COLORS, KEY_COLORS, SKIN_TONES, EYE_COLORS } from "../../../../src/lib/character/appearance";
import { renderHead, renderPosed } from "./render";
const G = 64, SCALE = 1; // game frame size
import type { Anchors, HeadLayer, PosedLayer, PoseKey } from "./types";

const [out, cls = "warrior", family = "plate", tier = "rare", hairIdx = "2", faceIdx = "0"] = process.argv.slice(2);
const load = <T,>(f: string): T | null => (fs.existsSync(path.join(__dirname, f)) ? (require(path.join(__dirname, f)) as T) : null); // eslint-disable-line @typescript-eslint/no-require-imports
const anchors = load<{ anchors: Record<PoseKey, Anchors> }>("anchors.ts")?.anchors;
if (!anchors) throw new Error("anchors.ts missing");
const layers: PixBuf[] = [];
const hair = load<{ hair: HeadLayer[] }>("hair.ts")?.hair?.[Number(hairIdx)];
const gear = load<{ gear: Record<string, PosedLayer | HeadLayer> }>(`gear-${family}.ts`)?.gear;
const weapons = load<{ weapons: Record<string, PosedLayer>; offhands: Record<string, PosedLayer>; amulet: PosedLayer }>("weapons.ts");
const t = tier === "none" ? null : (tier as "rare");
const pickRow = (b: PixBuf, row: number) => { const o = new PixBuf(b.width, G * SCALE); for (let y = 0; y < G * SCALE; y++) for (let x = 0; x < b.width; x++) { const p = b.get(x, y + row * G * SCALE); if (p[3]) o.set(x, y, p); } return o; };
if (hair) layers.push(pickRow(renderHead(hair, anchors, null, true), 0));
if (gear && t) layers.push(renderPosed(gear.cape as PosedLayer, t));
const body = load<{ bodies: PosedLayer[] }>("body.ts")?.bodies?.[0];
if (body) layers.push(renderPosed(body));
const face = load<{ faces: HeadLayer[] }>("faces.ts")?.faces?.[Number(faceIdx)];
if (face) layers.push(pickRow(renderHead(face, anchors, null, true), 0));
if (hair) layers.push(pickRow(renderHead(hair, anchors, null, true), 1));
if (gear && t) for (const k of ["pants", "boots", "chest", "belt", "gloves"]) if (gear[k]) layers.push(renderPosed(gear[k] as PosedLayer, t));
if (gear && t && gear.helmet) layers.push(renderHead(gear.helmet as HeadLayer, anchors, t));
if (weapons && t) {
  if (weapons.offhands?.[cls]) layers.push(renderPosed(weapons.offhands[cls], t));
  if (weapons.weapons?.[cls]) layers.push(renderPosed(weapons.weapons[cls], t));
  if (weapons.amulet) layers.push(renderPosed(weapons.amulet, t));
}
// palette swap for preview
const hx = (h: string) => parseInt(h.slice(1), 16);
const swap = new Map<number, number>();
KEY_COLORS.skin.forEach((k, i) => swap.set(hx(k), hx(SKIN_TONES[1].colors[i])));
KEY_COLORS.hair.forEach((k, i) => swap.set(hx(k), hx(HAIR_COLORS[3].colors[i])));
swap.set(hx(KEY_COLORS.eye[0]), hx(EYE_COLORS[3].color));
const frames = [0, 4, 7, 9]; // idle, attack, cast, hurt
const F = G * SCALE, Z = 3;
const png = new PNG({ width: frames.length * F * Z, height: F * Z });
for (let i = 0; i < png.data.length; i += 4) { png.data[i] = 140; png.data[i + 1] = 136; png.data[i + 2] = 118; png.data[i + 3] = 255; }
frames.forEach((fi, col) => {
  for (const L of layers)
    for (let y = 0; y < F; y++)
      for (let x = 0; x < F; x++) {
        const p = L.get(fi * F + x, y);
        if (!p[3]) continue;
        const c = swap.get((p[0] << 16) | (p[1] << 8) | p[2]) ?? ((p[0] << 16) | (p[1] << 8) | p[2]);
        for (let sy = 0; sy < Z; sy++) for (let sx = 0; sx < Z; sx++) {
          const di = (((y * Z + sy) * png.width) + (col * F + x) * Z + sx) * 4;
          png.data[di] = (c >> 16) & 255; png.data[di + 1] = (c >> 8) & 255; png.data[di + 2] = c & 255;
        }
      }
});
fs.writeFileSync(out, PNG.sync.write(png));
console.log(`ok → ${out} (layers: ${layers.length})`);
