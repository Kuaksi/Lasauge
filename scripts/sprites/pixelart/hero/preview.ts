/**
 * Preview a composited hero exactly as the build renders it.
 *   tsx preview.ts <out.png> <side|front> <cls> <family> <tier|none> <hairIdx> <faceIdx> [uniqueId,uniqueId,…]
 * side  → idle, attack, cast, hurt;   front → one idle frame.
 * Tier may be a comma list (e.g. common,rare,epic,legendary) to render one column group per tier.
 * Front hair is hidden while a helmet is worn (same rule as the game). RACE=<id> env adds a race overlay.
 */
import fs from "node:fs";
import { PNG } from "pngjs";
import type { PixBuf } from "../../../../src/lib/sprites/pixbuf";
import { HAIR_COLORS, KEY_COLORS, SKIN_TONES, EYE_COLORS } from "../../../../src/lib/character/appearance";
import { LASAUGE_BY_ID, UNIQUE_BY_ID as MYTHIC_BY_ID } from "../../../../src/lib/gear/uniques";
const UNIQUE_BY_ID = { ...MYTHIC_BY_ID, ...LASAUGE_BY_ID };
import { buildHandHeroSprites } from "./build";

const [out, view = "side", cls = "warrior", family = "plate", tierArg = "epic", hairIdx = "2", faceIdx = "0", uniqArg = ""] = process.argv.slice(2);
const sheets = buildHandHeroSprites();
const F = 64;
const front = view === "front";
const frames = front ? [0] : [0, 4, 7, 9];
const uniques = uniqArg ? uniqArg.split(",").filter(Boolean) : [];
const uniqueSlot = new Map(uniques.map((id) => [UNIQUE_BY_ID[id]?.slot, id]));

type L = { sheet: PixBuf | undefined; row: number };
function layersFor(tier: string): L[] {
  const p = front ? "hero/front/" : "hero/";
  const s = (k: string) => sheets[p + k];
  const gear = (slot: string, key: string): L | null => {
    const u = uniqueSlot.get(slot as never);
    if (u) return { sheet: s(`unique-${u}.png`), row: 0 };
    return tier === "none" ? null : { sheet: s(`${key}-${tier}.png`), row: 0 };
  };
  const helmet = gear("helmet", `helmet-${family}`);
  const L: (L | null)[] = [
    { sheet: s(`hair-${hairIdx}.png`), row: 0 },
    gear("cape", `cape-${family}`),
    { sheet: s("body-0.png"), row: 0 },
    { sheet: s(`face-${faceIdx}.png`), row: 0 },
    helmet ? null : { sheet: s(`hair-${hairIdx}.png`), row: 1 },
    gear("pants", `pants-${family}`),
    gear("boots", `boots-${family}`),
    gear("chest", `chest-${family}`),
    gear("belt", `belt-${family}`),
    gear("gloves", `gloves-${family}`),
    process.env.RACE ? { sheet: s(`race-${process.env.RACE}.png`), row: 0 } : null,
    helmet,
    gear("offhand", `offhand-${cls}`),
    gear("weapon", `weapon-${cls}`),
    gear("amulet", "amulet"),
  ];
  return L.filter((x): x is L => !!x && !!x.sheet);
}

const hx = (h: string) => parseInt(h.slice(1), 16);
const swap = new Map<number, number>();
KEY_COLORS.skin.forEach((k, i) => swap.set(hx(k), hx(SKIN_TONES[1].colors[i])));
KEY_COLORS.hair.forEach((k, i) => swap.set(hx(k), hx(HAIR_COLORS[3].colors[i])));
swap.set(hx(KEY_COLORS.eye[0]), hx(EYE_COLORS[3].color));

const tiers = tierArg.split(",");
const Z = 3;
const cols = tiers.length * frames.length;
const png = new PNG({ width: cols * F * Z, height: F * Z });
for (let i = 0; i < png.data.length; i += 4) png.data.set([140, 136, 118, 255], i);
tiers.forEach((tier, ti) => {
  const layers = layersFor(tier);
  frames.forEach((fi, c) => {
    const col = ti * frames.length + c;
    for (const { sheet, row } of layers)
      for (let y = 0; y < F; y++)
        for (let x = 0; x < F; x++) {
          const sx = fi * F + x;
          if (!sheet || sx >= sheet.width) continue;
          const p = sheet.get(sx, y + row * F);
          if (!p[3]) continue;
          const c0 = (p[0] << 16) | (p[1] << 8) | p[2];
          const c1 = swap.get(c0) ?? c0;
          for (let sy = 0; sy < Z; sy++)
            for (let sxx = 0; sxx < Z; sxx++) {
              const di = ((y * Z + sy) * png.width + (col * F + x) * Z + sxx) * 4;
              png.data[di] = (c1 >> 16) & 255;
              png.data[di + 1] = (c1 >> 8) & 255;
              png.data[di + 2] = c1 & 255;
            }
        }
  });
});
fs.writeFileSync(out, PNG.sync.write(png));
console.log(`ok → ${out}`);
