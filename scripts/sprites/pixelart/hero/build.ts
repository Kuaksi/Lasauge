/**
 * Render whichever hand-authored hero layers exist into the same sheet names the game already loads
 * (public/sprites/hero/*.png). Anything not hand-authored yet keeps its procedural fallback.
 */
import fs from "node:fs";
import path from "node:path";
import type { PixBuf } from "../../../../src/lib/sprites/pixbuf";
import { TIERS } from "../../../../src/lib/game/config";
import { renderHead, renderPosed, validateRows } from "./render";
import type { Anchors, HeadLayer, PosedLayer, PoseKey } from "./types";
import { POSE_KEYS } from "./types";

const dir = __dirname;
const load = <T,>(f: string): T | null => {
  const file = path.join(dir, f);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return fs.existsSync(file) ? (require(file) as T) : null;
};

function checkPosed(name: string, l: PosedLayer, tiered: boolean) {
  const errs = POSE_KEYS.flatMap((p) => validateRows(`${name}.${p}`, l.poses[p], l.palette, tiered));
  if (errs.length) throw new Error(errs.slice(0, 8).join("\n"));
}
function checkHead(name: string, l: HeadLayer, tiered: boolean) {
  const errs = [...validateRows(`${name}.rows`, l.rows, l.palette, tiered), ...(l.rows2 ? validateRows(`${name}.rows2`, l.rows2, l.palette, tiered) : [])];
  if (errs.length) throw new Error(errs.slice(0, 8).join("\n"));
}

export function buildHandHeroSprites(): Record<string, PixBuf> {
  const out: Record<string, PixBuf> = {};
  const anchors = load<{ anchors: Record<PoseKey, Anchors> }>("anchors.ts")?.anchors;
  if (!anchors) return out;
  load<{ bodies: PosedLayer[] }>("body.ts")?.bodies.forEach((b, i) => {
    checkPosed(`body${i}`, b, false);
    out[`hero/body-${i}.png`] = renderPosed(b);
  });
  load<{ faces: HeadLayer[] }>("faces.ts")?.faces.forEach((f, i) => {
    checkHead(`face${i}`, f, false);
    out[`hero/face-${i}.png`] = renderHead(f, anchors, null, true);
  });
  load<{ hair: HeadLayer[] }>("hair.ts")?.hair.forEach((h, i) => {
    checkHead(`hair${i}`, h, false);
    out[`hero/hair-${i}.png`] = renderHead(h, anchors, null, true);
  });
  for (const fam of ["cloth", "leather", "plate"]) {
    const gear = load<{ gear: Record<string, PosedLayer | HeadLayer> }>(`gear-${fam}.ts`)?.gear;
    if (!gear) continue;
    for (const [slot, layer] of Object.entries(gear)) {
      const isHead = "rows" in layer;
      if (isHead) checkHead(`${fam}.${slot}`, layer as HeadLayer, true);
      else checkPosed(`${fam}.${slot}`, layer as PosedLayer, true);
      for (const tier of TIERS)
        out[`hero/${slot}-${fam}-${tier}.png`] = isHead ? renderHead(layer as HeadLayer, anchors, tier) : renderPosed(layer as PosedLayer, tier);
    }
  }
  const w = load<{ weapons?: Record<string, PosedLayer>; offhands?: Record<string, PosedLayer>; amulet?: PosedLayer }>("weapons.ts");
  for (const [cls, l] of Object.entries(w?.weapons ?? {})) {
    checkPosed(`weapon.${cls}`, l, true);
    for (const tier of TIERS) out[`hero/weapon-${cls}-${tier}.png`] = renderPosed(l, tier);
  }
  for (const [cls, l] of Object.entries(w?.offhands ?? {})) {
    checkPosed(`offhand.${cls}`, l, true);
    for (const tier of TIERS) out[`hero/offhand-${cls}-${tier}.png`] = renderPosed(l, tier);
  }
  if (w?.amulet) {
    checkPosed("amulet", w.amulet, true);
    for (const tier of TIERS) out[`hero/amulet-${tier}.png`] = renderPosed(w.amulet, tier);
  }
  return out;
}
