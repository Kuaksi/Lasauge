import { PixBuf, hex } from "../../../../src/lib/sprites/pixbuf";
import type { Tier } from "../../../../src/lib/game/config";
import type { Anchors, FrontLayer, Graded, HeadLayer, PosedLayer, PoseKey } from "./types";

export const G = 32; // authored grid (style B: cute chibi, ~16×24 heroes)
export const SCALE = 1; // drawn 1:1 inside the 64×64 game frame
/** where the 48×48 grid sits inside the 64×64 frame (feet land on the frame's ground line) */
export const OFFSET = { x: 16, y: 30 };
/** Game pose order → authored pose. */
export const POSE_MAP: PoseKey[] = ["idle", "idle", "idle", "idle", "attack", "attack", "attack", "cast", "cast", "hurt"];
/** idle frames 2–3 breathe (upper body drops 1 px at the 32-px grid) */
const BOB = [0, 0, 1, 1, 0, 0, 0, 0, 0, 0];
const FRAME_PX = 64;

export const TIER_KEYS: Record<Tier, Record<string, string>> = {
  common: { "1": "#7a6a55", "2": "#a08a6c", "3": "#4e4236", "4": "#b09a74", "5": "#d8d0bc" },
  uncommon: { "1": "#4f8a3c", "2": "#7cbf55", "3": "#2e5a2a", "4": "#e7d3a6", "5": "#a8ff8a" },
  rare: { "1": "#3a64b8", "2": "#6a9cf0", "3": "#25387a", "4": "#d8dde8", "5": "#9fe0ff" },
  epic: { "1": "#7a3db8", "2": "#a86ee6", "3": "#46226e", "4": "#f2c94c", "5": "#ffb8f4" },
  legendary: { "1": "#d9731f", "2": "#ffa64a", "3": "#86400f", "4": "#ffe08a", "5": "#fff6c8" },
  mythic: { "1": "#c21f44", "2": "#ff5c74", "3": "#6a0f2a", "4": "#ffe66d", "5": "#7ffcff" },
  lasauge: { "1": "#ffc21a", "2": "#fff27a", "3": "#c27a00", "4": "#ffffff", "5": "#ff5cf0" },
};

export function validateRows(name: string, rows: string[] | undefined, palette: Record<string, string>, tiered: boolean): string[] {
  const errs: string[] = [];
  if (!rows) return [`${name}: missing`];
  if (rows.length !== G) errs.push(`${name}: ${rows.length} rows (needs ${G})`);
  rows.forEach((r, i) => {
    if (r.length !== G) errs.push(`${name} row ${i}: length ${r.length}`);
    for (const ch of r) if (ch !== "." && !(ch in palette) && !(tiered && "12345".includes(ch))) errs.push(`${name} row ${i}: unknown key '${ch}'`);
  });
  return errs;
}

function plot(out: PixBuf, rows: string[], palette: Record<string, string>, tier: Tier | null, ox: number, oy: number, dx: number, dy: number, bobRows: number) {
  rows.forEach((r, y) =>
    [...r].forEach((ch, x) => {
      if (ch === ".") return;
      const color = palette[ch] ?? (tier ? TIER_KEYS[tier][ch] : undefined);
      if (!color) return;
      const yy = y + dy + (bobRows && y < 22 ? bobRows : 0);
      const xx = x + dx;
      if (xx < 0 || yy < 0 || xx >= G || yy >= G) return;
      out.rect(ox + OFFSET.x + xx * SCALE, oy + OFFSET.y + yy * SCALE, SCALE, SCALE, hex(color));
    }),
  );
}

/** 10 game frames (640×64) from a posed layer. */
export function renderPosed(layer: PosedLayer, tier: Tier | null = null): PixBuf {
  const out = new PixBuf(FRAME_PX * POSE_MAP.length, FRAME_PX);
  POSE_MAP.forEach((pose, i) => plot(out, layer.poses[pose], layer.palette, tier, i * FRAME_PX, 0, 0, 0, BOB[i]));
  return out;
}

/** Head-only layer shifted per pose; with rows2 → two rows (e.g. face open/blink, hair back/front). */
export function renderHead(layer: HeadLayer, anchors: Record<PoseKey, Anchors>, tier: Tier | null = null, twoRows = false): PixBuf {
  const rowsList = twoRows ? [layer.rows, layer.rows2 ?? layer.rows] : [layer.rows];
  const out = new PixBuf(FRAME_PX * POSE_MAP.length, FRAME_PX * rowsList.length);
  rowsList.forEach((rows, ri) =>
    POSE_MAP.forEach((pose, i) => {
      const [dx, dy] = anchors[pose].head;
      plot(out, rows, layer.palette, tier, i * FRAME_PX, ri * FRAME_PX, dx, dy + BOB[i], 0);
    }),
  );
  return out;
}

/** Which detail grade (0–3) a tier uses. */
export const GRADE_OF: Record<Tier, number> = { common: 0, uncommon: 0, rare: 1, epic: 2, legendary: 3, mythic: 3, lasauge: 3 };
export function gradeFor<T>(g: Graded<T>, tier: Tier | null): T {
  return Array.isArray(g) ? g[tier ? GRADE_OF[tier] : 0] : g;
}

/** Front view: 4 breathing frames (256×64); with rows2 → two rows. */
export const FRONT_FRAMES = 4;
const FRONT_BOB = [0, 0, 1, 1];
export function renderFront(layer: FrontLayer, tier: Tier | null = null, twoRows = false): PixBuf {
  const rowsList = twoRows ? [layer.rows, layer.rows2 ?? layer.rows] : [layer.rows];
  const out = new PixBuf(FRAME_PX * FRONT_FRAMES, FRAME_PX * rowsList.length);
  rowsList.forEach((rows, ri) => FRONT_BOB.forEach((b, i) => plot(out, rows, layer.palette, tier, i * FRAME_PX, ri * FRAME_PX, 0, 0, b)));
  return out;
}
