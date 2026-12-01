/**
 * Bag icons cut from the hand-drawn hero art, so every item's icon looks like the real piece at its rarity:
 * the front-view layer (side view for capes) is cropped to its pixels and centred in a 24×24 icon
 * (halved with nearest-neighbour if it's bigger). Rings use the procedural icons unless a unique supplies one.
 */
import { PixBuf, hex } from "../../../../src/lib/sprites/pixbuf";
import { TIERS } from "../../../../src/lib/game/config";
import { TIER_KEYS, gradeFor } from "./render";
import type { Graded } from "./types";

/** A hand-drawn 24×24 icon (tier keys 1–5 allowed, like gear). */
export interface IconArt {
  palette: Record<string, string>;
  rows: string[];
}

export const ICON = 24;
const F = 64;

function bbox(src: PixBuf, fx: number) {
  let x0 = F, y0 = F, x1 = -1, y1 = -1;
  for (let y = 0; y < F; y++)
    for (let x = 0; x < F; x++)
      if (src.get(fx * F + x, y)[3]) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
  return x1 < 0 ? null : { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Crop frame 0 of a sheet into a centred 24×24 icon. */
export function iconFrom(src: PixBuf, minArea = 90): PixBuf | null {
  const b = bbox(src, 0);
  // too small to read as an icon (e.g. pants seen from the front) → keep the drawn/procedural icon
  if (!b || b.w * b.h < minArea || Math.min(b.w, b.h) < Math.min(6, Math.sqrt(minArea))) return null;
  const step = b.w > ICON || b.h > ICON ? Math.ceil(Math.max(b.w, b.h) / ICON) : 1;
  const w = Math.ceil(b.w / step), h = Math.ceil(b.h / step);
  const out = new PixBuf(ICON, ICON);
  const ox = Math.floor((ICON - w) / 2), oy = Math.floor((ICON - h) / 2);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = src.get(b.x0 + x * step, b.y0 + y * step);
      if (p[3]) out.set(ox + x, oy + y, p);
    }
  return out;
}

/** Derive icons/*.png from the rendered hero sheets (keys like "hero/front/chest-plate-rare.png"). */
export function buildArtIcons(sheets: Record<string, PixBuf>, drawn: Record<string, Graded<IconArt>> = {}): Record<string, PixBuf> {
  const out: Record<string, PixBuf> = {};
  // 1) hand-drawn icons (icons-*.ts) win
  for (const [key, g] of Object.entries(drawn))
    for (const tier of TIERS) {
      const art = gradeFor(g, tier);
      const ic = new PixBuf(ICON, ICON);
      art.rows.forEach((r, y) => [...r].forEach((ch, x) => {
        if (ch === "." || x >= ICON || y >= ICON) return;
        const c = art.palette[ch] ?? TIER_KEYS[tier][ch];
        if (c) ic.set(x, y, hex(c));
      }));
      out[`icons/${key}-${tier}.png`] = ic;
    }
  const put = (name: string, sheet: PixBuf | undefined) => {
    if (out[`icons/${name}.png`]) return;
    const ic = sheet && iconFrom(sheet);
    if (ic) out[`icons/${name}.png`] = ic;
  };
  for (const tier of TIERS) {
    for (const fam of ["cloth", "leather", "plate"])
      for (const slot of ["helmet", "chest", "pants", "gloves", "boots", "belt", "cape"]) {
        const view = slot === "cape" ? "hero/" : "hero/front/";
        put(`${slot}-${fam}-${tier}`, sheets[`${view}${slot}-${fam}-${tier}.png`]);
      }
    for (const cls of ["wizard", "rogue", "warrior", "shaman", "hunter"]) {
      put(`weapon-${cls}-${tier}`, sheets[`hero/front/weapon-${cls}-${tier}.png`]);
      put(`offhand-${cls}-${tier}`, sheets[`hero/front/offhand-${cls}-${tier}.png`] ?? sheets[`hero/offhand-${cls}-${tier}.png`]);
    }
    put(`amulet-any-${tier}`, sheets[`hero/front/amulet-${tier}.png`]);
  }
  for (const key of Object.keys(sheets)) {
    const m = /^hero\/(front\/)?unique-([a-z0-9-]+)\.png$/.exec(key);
    if (!m || out[`icons/unique-${m[2]}.png`]) continue;
    // one-of-a-kinds always get an icon: front view, else side view, else whatever small crop there is
    const front = sheets[`hero/front/unique-${m[2]}.png`], side = sheets[`hero/unique-${m[2]}.png`];
    const ic = (front && iconFrom(front)) || (side && iconFrom(side)) || (side && iconFrom(side, 12)) || (front && iconFrom(front, 12));
    if (ic) out[`icons/unique-${m[2]}.png`] = ic;
  }
  return out;
}
