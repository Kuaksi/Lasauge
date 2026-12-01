/**
 * Render whichever hand-authored hero layers exist into the same sheet names the game already loads
 * (public/sprites/hero/*.png). Anything not hand-authored yet keeps its procedural fallback.
 */
import fs from "node:fs";
import path from "node:path";
import { PixBuf, hex } from "../../../../src/lib/sprites/pixbuf";
import { TIERS } from "../../../../src/lib/game/config";
import { gradeFor, renderFront, renderHead, renderPosed, validateRows } from "./render";
import type { Anchors, FrontLayer, Graded, HeadLayer, PosedLayer, PoseKey } from "./types";
import { POSE_KEYS } from "./types";
import { buildArtIcons, type IconArt } from "./icons";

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
function grades<T>(g: Graded<T>): T[] {
  return Array.isArray(g) ? g : [g];
}
function checkHead(name: string, l: HeadLayer | FrontLayer, tiered: boolean) {
  const errs = [...validateRows(`${name}.rows`, l.rows, l.palette, tiered), ...(l.rows2 ? validateRows(`${name}.rows2`, l.rows2, l.palette, tiered) : [])];
  if (errs.length) throw new Error(errs.slice(0, 8).join("\n"));
}

/** Art for one Mythic unique (see src/lib/gear/uniques.ts). Rings/amulets may supply only `icon` (24×24 rows). */
export interface UniqueArt {
  side?: PosedLayer | HeadLayer;
  front?: FrontLayer;
  icon?: { palette: Record<string, string>; rows: string[] };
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
    for (const [slot, graded] of Object.entries(gear as Record<string, Graded<PosedLayer | HeadLayer>>)) {
      grades(graded).forEach((layer, g) => {
        if ("rows" in layer) checkHead(`${fam}.${slot}[${g}]`, layer, true);
        else checkPosed(`${fam}.${slot}[${g}]`, layer, true);
      });
      for (const tier of TIERS) {
        const layer = gradeFor(graded, tier);
        out[`hero/${slot}-${fam}-${tier}.png`] = "rows" in layer ? renderHead(layer, anchors, tier) : renderPosed(layer, tier);
      }
    }
  }
  type WeaponFile<T> = { weapons?: Record<string, Graded<T>>; offhands?: Record<string, Graded<T>>; amulet?: Graded<T> };
  // weapons.ts holds the main weapons; offhands.ts (if present) the off-hands + amulet.
  const merge = <T,>(a: WeaponFile<T> | null, b: WeaponFile<T> | null): WeaponFile<T> => ({ weapons: a?.weapons ?? b?.weapons, offhands: b?.offhands ?? a?.offhands, amulet: b?.amulet ?? a?.amulet });
  const w = merge(load<WeaponFile<PosedLayer>>("weapons.ts"), load<WeaponFile<PosedLayer>>("offhands.ts"));
  const posedSet = (name: string, graded: Graded<PosedLayer>) => {
    grades(graded).forEach((l, g) => checkPosed(`${name}[${g}]`, l, true));
    for (const tier of TIERS) out[`hero/${name}-${tier}.png`] = renderPosed(gradeFor(graded, tier), tier);
  };
  for (const [cls, l] of Object.entries(w?.weapons ?? {})) posedSet(`weapon-${cls}`, l);
  for (const [cls, l] of Object.entries(w?.offhands ?? {})) posedSet(`offhand-${cls}`, l);
  if (w?.amulet) posedSet("amulet", w.amulet);

  // ── Front view (hub / Hero / Bag) ──
  const front = <T,>(f: string) => load<T>(path.join("front", f));
  front<{ bodies: FrontLayer[] }>("body.ts")?.bodies.forEach((b, i) => {
    checkHead(`front.body${i}`, b, false);
    out[`hero/front/body-${i}.png`] = renderFront(b);
  });
  front<{ faces: FrontLayer[] }>("faces.ts")?.faces.forEach((f, i) => {
    checkHead(`front.face${i}`, f, false);
    out[`hero/front/face-${i}.png`] = renderFront(f, null, true);
  });
  front<{ hair: FrontLayer[] }>("hair.ts")?.hair.forEach((h, i) => {
    checkHead(`front.hair${i}`, h, false);
    out[`hero/front/hair-${i}.png`] = renderFront(h, null, true);
  });
  const frontSet = (name: string, graded: Graded<FrontLayer>) => {
    grades(graded).forEach((l, g) => checkHead(`front.${name}[${g}]`, l, true));
    for (const tier of TIERS) out[`hero/front/${name}-${tier}.png`] = renderFront(gradeFor(graded, tier), tier);
  };
  for (const fam of ["cloth", "leather", "plate"]) {
    const gear = front<{ gear: Record<string, Graded<FrontLayer>> }>(`gear-${fam}.ts`)?.gear;
    for (const [slot, g] of Object.entries(gear ?? {})) frontSet(`${slot}-${fam}`, g);
  }
  const fw = merge(front<WeaponFile<FrontLayer>>("weapons.ts"), front<WeaponFile<FrontLayer>>("offhands.ts"));
  for (const [cls, l] of Object.entries(fw?.weapons ?? {})) frontSet(`weapon-${cls}`, l);
  for (const [cls, l] of Object.entries(fw?.offhands ?? {})) frontSet(`offhand-${cls}`, l);
  if (fw?.amulet) frontSet("amulet", fw.amulet);

  // ── Race overlays (ears, tusks, beards…; skin key colors so they follow the skin tone) ──
  const races = load<{ races: Record<string, { side: PosedLayer; front: FrontLayer }> }>("races.ts")?.races ?? {};
  for (const [id, r] of Object.entries(races)) {
    checkPosed(`race.${id}`, r.side, false);
    checkHead(`front.race.${id}`, r.front, false);
    out[`hero/race-${id}.png`] = renderPosed(r.side);
    out[`hero/front/race-${id}.png`] = renderFront(r.front);
  }

  // ── Mythic uniques (fixed colors; tier keys use the mythic palette) ──
  // uniques.ts and/or uniques-*.ts (split between artists)
  const u: Record<string, UniqueArt> = {};
  for (const f of fs.readdirSync(dir).filter((n) => /^uniques(-[a-z0-9]+)?\.ts$/.test(n))) Object.assign(u, load<{ uniques: Record<string, UniqueArt> }>(f)?.uniques ?? {});
  for (const [id, art] of Object.entries(u)) {
    if (art.side) {
      if ("rows" in art.side) {
        checkHead(`unique.${id}.side`, art.side, true);
        out[`hero/unique-${id}.png`] = renderHead(art.side, anchors, "mythic");
      } else {
        checkPosed(`unique.${id}.side`, art.side, true);
        out[`hero/unique-${id}.png`] = renderPosed(art.side, "mythic");
      }
    }
    if (art.front) {
      checkHead(`unique.${id}.front`, art.front, true);
      out[`hero/front/unique-${id}.png`] = renderFront(art.front, "mythic");
    }
    if (art.icon) {
      const ic = new PixBuf(24, 24);
      art.icon.rows.forEach((r, y) => [...r].forEach((ch, x) => {
        const c = art.icon!.palette[ch];
        if (ch !== "." && c && x < 24 && y < 24) ic.set(x, y, hex(c));
      }));
      out[`icons/unique-${id}.png`] = ic;
    }
  }
  // hand-drawn icons: icons-*.ts export `icons: Record<"<slot>-<variant>", Graded<IconArt>>`
  const drawn: Record<string, Graded<IconArt>> = {};
  for (const f of fs.readdirSync(dir).filter((n) => /^icons-[a-z0-9]+\.ts$/.test(n))) Object.assign(drawn, load<{ icons: Record<string, Graded<IconArt>> }>(f)?.icons ?? {});
  // hand-drawn unique icons (art.icon) win over icons cropped from the sprites
  return { ...buildArtIcons(out, drawn), ...out };
}
