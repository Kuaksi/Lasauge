/**
 * Town buildings, part A: cathedral, PH Burgers, Cobblestone, Hero Academy, Your Home (inn) and the four León houses.
 * Top-down 3/4 view: roof seen from above in the upper part of the rect, facade with the door at the bottom.
 * Light from the top-left; every art function draws strictly inside its pixel rect (the collision box).
 */
import type { PixBuf } from "../../../src/lib/sprites/pixbuf";
import { BUILDING_BY_ID, BURGER_SIGN, TILE, type BuildingId } from "../../../src/lib/town/layout";
import type { BuildingArt } from "./buildings";

// ── palette (sampled from the León scene, hue-shifted ramps: highlights warm, shadows toward purple) ──────────────
type Ramp = readonly string[];
const OL = "#4a2a26"; // warm dark outline
const OLD = "#3a2630"; // deepest outline / interiors
const WHITE: Ramp = ["#fffbf2", "#f3ecdf", "#e2d6c2", "#c9bccb", "#9a93c1"];
const TERRA: Ramp = ["#ffc090", "#f59a6a", "#e0683e", "#c24c38", "#9e3a32", "#6e2e3a"];
const WOOD: Ramp = ["#d0905a", "#a8653a", "#7d4a30", "#5a3228"];
const STONE: Ramp = ["#f0e4cc", "#d6c6a8", "#b4a189", "#8e7c74", "#6a5c66"];
const GREY: Ramp = ["#e8e4dc", "#c8c2ba", "#a49ea4", "#7e7890", "#5a5470"];
const TEAL: Ramp = ["#92e2cf", "#5cc3b3", "#3d9792", "#2e6a76"];
const SLATE: Ramp = ["#c0d4fa", "#9ab8f0", "#6a8ad8", "#4a64b4", "#36478a", "#272a5e"];
const SHINGLE: Ramp = ["#f0a878", "#d88a5a", "#b0603e", "#8a4434", "#683034", "#4a2430"];
const ORANGE: Ramp = ["#ffc8a0", "#f5a478", "#d9805a", "#a85a50"];
const BLUE: Ramp = ["#c4e8f6", "#8ccbe8", "#5f9ec8", "#4a6c9e"];
const YELLOW: Ramp = ["#fff1b0", "#f6d878", "#e0aa58", "#b07a4e"];
const LILAC: Ramp = ["#ece2f2", "#cdbbe4", "#a690c8", "#7a6aa0"];
const PINK: Ramp = ["#ffd2c4", "#f6a894", "#d87a78", "#a85468"];
const PLASTER: Ramp = ["#fff4dc", "#f6e2bc", "#e2c090", "#b48a70"];
const GLASS = ["#2e2a48", "#4a4e80", "#8aa0c8"];
const LIT = ["#fff4c0", "#ffd468", "#f0a040", "#c06a34"];
const GOLD = ["#fff1a0", "#f6c84a", "#d08a2e", "#9a5a2a"];
const GREEN = ["#a8d870", "#6cb04e", "#3d7a46", "#2c5040"];
const RED = ["#ff7a5a", "#e0473a", "#a83038", "#6e2436"];
const FLOWERS = ["#ff7a9a", "#e84a6a", "#ffd468", "#f6f0ff"];

// ── a clipped, offset drawing context: everything is local to the building rect ─────────────────────────────────
class G {
  constructor(readonly b: PixBuf, readonly ox: number, readonly oy: number, readonly w: number, readonly h: number) {}
  px(x: number, y: number, c: string | null) {
    x = Math.round(x); y = Math.round(y);
    if (c === null || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.b.set(this.ox + x, this.oy + y, c);
  }
  rect(x: number, y: number, w: number, h: number, c: string) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
  }
  hl(x0: number, x1: number, y: number, c: string) { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.px(x, y, c); }
  vl(x: number, y0: number, y1: number, c: string) { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) this.px(x, y, c); }
  frame(x: number, y: number, w: number, h: number, c: string) {
    this.hl(x, x + w - 1, y, c); this.hl(x, x + w - 1, y + h - 1, c); this.vl(x, y, y + h - 1, c); this.vl(x + w - 1, y, y + h - 1, c);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: string) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.px(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  /** Fill a shape given by a predicate over [x0,x1]×[y0,y1], colour per pixel, with an inner outline on its edge. */
  shape(x0: number, y0: number, x1: number, y1: number, inside: (x: number, y: number) => boolean,
    color: (x: number, y: number) => string | null, outline: string | null = OL) {
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        if (!inside(x, y)) continue;
        const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
        this.px(x, y, edge && outline ? outline : color(x, y));
      }
  }
}

const hash = (a: number, b: number) => {
  let h = (a * 374761393 + b * 668265263) >>> 0;
  h = ((h ^ (h >>> 13)) * 1274126177) >>> 0;
  return (h ^ (h >>> 16)) / 4294967296;
};

/** door centre (local px) from the layout's door tiles, or a fallback */
function doorCx(id: BuildingId, fallback: number) {
  const bl = BUILDING_BY_ID[id];
  return bl.door ? (bl.door.x + bl.door.w / 2 - bl.x) * TILE : fallback;
}

// ── building blocks ─────────────────────────────────────────────────────────────────────────────────────────────

/** lit sphere / dome; clipBottom cuts it flat (a dome sitting on a drum) */
function sphere(g: G, cx: number, cy: number, rx: number, ry: number, r: Ramp, clipBottom = Infinity, outline = OL) {
  const inside = (x: number, y: number) => {
    if (y > clipBottom) return false;
    const nx = (x - cx) / (rx + 0.5), ny = (y - cy) / (ry + 0.5);
    return nx * nx + ny * ny <= 1;
  };
  g.shape(cx - rx, cy - ry, cx + rx, Math.min(cy + ry, clipBottom), inside, (x, y) => {
    const nx = (x - cx) / (rx + 0.5), ny = (y - cy) / (ry + 0.5);
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const l = -0.55 * nx - 0.55 * ny + 0.63 * nz;
    return l > 0.78 ? r[0] : l > 0.42 ? r[1] : l > 0.05 ? r[2] : r[3];
  }, outline);
}

/**
 * Tiled hip roof seen from above. `hip` = how far the side faces reach in, `ridge` = ridge row (from the top).
 * Back slope and left hip are lit, the front slope is mid, the right hip is in shade.
 * p = 6 tones [hi2, hi, base, mid, shadow, deep].
 */
type RoofStyle = "barrel" | "shingle" | "slate";
function hipRoof(g: G, x: number, y: number, w: number, h: number, p: Ramp, hip: number, ridge: number, style: RoofStyle = "barrel") {
  const lb = (j: number) => (j <= ridge ? (hip * j) / Math.max(1, ridge) : (hip * (h - 1 - j)) / Math.max(1, h - 1 - ridge));
  const face = (i: number, j: number) => {
    if (i < lb(j)) return "L";
    if (i > w - 1 - lb(j)) return "R";
    return j < ridge ? "B" : "F";
  };
  const base = { L: 1, B: 1, F: 2, R: 3 } as const;
  const [tw, th, stagger] = style === "barrel" ? [4, 5, 0] : style === "shingle" ? [6, 4, 3] : [6, 4, 3];
  const inside = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= w || j >= h) return false;
    if ((i === 0 || i === w - 1) && (j === 0 || j === h - 1)) return false;
    return true;
  };
  g.shape(x, y, x + w - 1, y + h - 1, (X, Y) => inside(X - x, Y - y), (X, Y) => {
    const i = X - x, j = Y - y;
    const f = face(i, j);
    if (j === h - 2) return i % tw === 0 ? p[5] : p[4]; // eave edge
    if (hip > 0 && j > 0 && f !== "R" && Math.abs(i - lb(j)) < 0.5) return p[0];
    if (hip > 0 && j > 0 && f !== "L" && Math.abs(w - 1 - i - lb(j)) < 0.5) return p[4];
    if (j === ridge && f !== "L" && f !== "R") return i % 3 === 0 ? p[1] : p[0];
    let t: number = base[f];
    const rowJ = f === "B" ? ridge - 1 - j : j - ridge - 1;
    const band = ((rowJ % th) + th) % th;
    const row = Math.floor(rowJ / th);
    const ci = (((i + (((row % 2) + 2) % 2) * stagger) % tw) + tw) % tw;
    if (style === "barrel") {
      if (ci === 0) t += 1;
      else if (ci === 1) t -= band === th - 1 ? 0 : 1;
      else if (band === th - 1) t += 1;
    } else {
      if (band === th - 1) t += 1;
      else if (ci === 0) t += 1;
      else if (style === "shingle" && band === 0 && ci <= 2) t -= 1;
      else if (style === "slate" && band === 0 && ci === 1) t -= 1;
    }
    if (i === 1) t -= 1;
    if (i >= w - 3) t += 1;
    return p[Math.max(0, Math.min(p.length - 1, t))];
  });
}

/** Slate roof (fish-scale shingles) for the academy */
function slateRoof(g: G, x: number, y: number, w: number, h: number, hip: number, ridge: number) {
  hipRoof(g, x, y, w, h, SLATE, hip, ridge, "slate");
}

/** Plain wall face with eave shadow at the top, lit left edge, shaded right edge and an outlined plinth */
function wallFace(g: G, x: number, y: number, w: number, h: number, r: Ramp, plinth: Ramp = STONE, plinthH = 4) {
  g.rect(x, y, w, h, r[1]);
  g.vl(x + 1, y, y + h - 1, r[0]);
  g.vl(x + w - 2, y, y + h - 1, r[2]);
  g.hl(x, x + w - 1, y, r[3]);
  g.hl(x, x + w - 1, y + 1, r[2]);
  g.rect(x, y + h - plinthH, w, plinthH, plinth[2]);
  g.hl(x, x + w - 1, y + h - plinthH, plinth[1]);
  g.vl(x, y, y + h - 1, OL);
  g.vl(x + w - 1, y, y + h - 1, OL);
  g.hl(x, x + w - 1, y + h - 1, OL);
}

/** Colonial window: trim, dark glass with a reflection, iron grille, sill and optional flower box */
function grilleWindow(g: G, x: number, y: number, w: number, h: number, trim: Ramp, flowers = false, arch = false) {
  // trim
  g.rect(x - 1, y - 1, w + 2, h + 2, trim[0]);
  g.frame(x - 2, y - 2, w + 4, h + 4, OL);
  if (arch) {
    g.px(x - 2, y - 2, null); g.px(x - 1, y - 2, OL); g.px(x - 2, y - 1, OL);
    g.px(x + w + 1, y - 2, null);
  }
  // glass
  g.rect(x, y, w, h, GLASS[1]);
  g.hl(x, x + w - 1, y, GLASS[0]);
  g.vl(x, y, y + h - 1, GLASS[0]);
  for (let k = 0; k < Math.min(w, h) - 2; k++) if (k < 3) g.px(x + w - 2 - k, y + 1 + k, GLASS[2]);
  // grille
  for (let i = x + 1; i < x + w; i += 3) g.vl(i, y, y + h - 1, OLD);
  g.hl(x, x + w - 1, y + (h >> 1), OLD);
  // sill
  g.hl(x - 2, x + w + 1, y + h + 1, trim[0]);
  g.hl(x - 2, x + w + 1, y + h + 2, trim[2]);
  g.px(x - 2, y + h + 1, OL); g.px(x + w + 1, y + h + 1, OL);
  if (flowers) flowerBox(g, x - 1, y + h + 2, w + 2);
}

function flowerBox(g: G, x: number, y: number, w: number) {
  g.rect(x, y + 1, w, 3, WOOD[1]);
  g.hl(x, x + w - 1, y + 1, WOOD[0]);
  g.hl(x, x + w - 1, y + 3, WOOD[3]);
  for (let i = 0; i < w; i++) {
    const v = hash(x + i, y);
    g.px(x + i, y, i % 2 === 0 ? GREEN[1] : GREEN[2]);
    if (i % 3 === 1) g.px(x + i, y - 1, v < 0.5 ? FLOWERS[0] : FLOWERS[2]);
    if (i % 3 === 1) g.px(x + i, y, v < 0.5 ? FLOWERS[1] : GOLD[2]);
  }
}

/** Lit cottage window with cross muntins */
function litWindow(g: G, x: number, y: number, w: number, h: number, frame: Ramp = WOOD) {
  g.rect(x - 1, y - 1, w + 2, h + 2, frame[1]);
  g.frame(x - 2, y - 2, w + 4, h + 4, OL);
  g.rect(x, y, w, h, LIT[1]);
  g.rect(x, y + (h >> 1), w, h - (h >> 1), LIT[2]);
  g.px(x, y, LIT[0]); g.px(x + 1, y, LIT[0]); g.px(x, y + 1, LIT[0]);
  g.vl(x + (w >> 1), y, y + h - 1, frame[2]);
  g.hl(x, x + w - 1, y + (h >> 1) - 1, frame[2]);
}

/**
 * Doorway centred on cx touching `bottom`. open = dark warm interior with the leaves swung in (walk-in look);
 * closed = wooden double doors.
 */
function doorway(g: G, cx: number, bottom: number, w: number, h: number,
  o: { open?: boolean; arch?: boolean; trim?: Ramp; wood?: Ramp; step?: Ramp } = {}) {
  const x0 = Math.round(cx - w / 2), x1 = x0 + w - 1, y0 = bottom - h + 1;
  const wood = o.wood ?? WOOD;
  const r = w / 2;
  const inArch = (x: number, y: number, grow: number) => {
    if (x < x0 - grow || x > x1 + grow || y < y0 - grow || y > bottom) return false;
    if (!o.arch) return true;
    const ay = y0 + r - grow * 0;
    if (y >= ay) return true;
    const dx = x - (x0 + x1) / 2, dy = y - ay;
    return dx * dx + dy * dy <= (r + grow) * (r + grow);
  };
  // trim
  if (o.trim) {
    const t = o.trim;
    g.shape(x0 - 3, y0 - 3, x1 + 3, bottom, (x, y) => inArch(x, y, 2) && y <= bottom, (x, y) => (x < cx ? t[0] : t[1]), OL);
  }
  // opening
  g.shape(x0 - 1, y0 - 1, x1 + 1, bottom, (x, y) => inArch(x, y, 0), (x, y) => {
    if (o.open) {
      const leaf = Math.max(3, Math.round(w / 6));
      if (x < x0 + leaf) return x === x0 + leaf - 1 ? wood[3] : wood[1];
      if (x > x1 - leaf) return x === x1 - leaf + 1 ? wood[3] : wood[2];
      const dy = bottom - y;
      if (dy < 4) return LIT[3];
      if (dy < 8) return "#5a3430";
      return OLD;
    }
    const rel = x - x0;
    if (Math.abs(x - (x0 + x1) / 2) < 0.6) return wood[3];
    if (rel % 4 === 0) return wood[2];
    if (rel % 4 === 1) return wood[0];
    return wood[1];
  }, OL);
  if (!o.open) {
    // knobs and studs
    const m = Math.round((x0 + x1) / 2);
    const ky = bottom - Math.round(h * 0.45);
    g.px(m - 2, ky, GOLD[1]); g.px(m + 2, ky, GOLD[1]);
    g.hl(x0 + 1, x1 - 1, bottom - 2, wood[3]);
  } else {
    // light spilling on the threshold
    g.hl(x0 + 1, x1 - 1, bottom, LIT[2]);
  }
  if (o.step) {
    g.hl(x0 - 2, x1 + 2, bottom, o.step[0]);
    g.px(x0 - 3, bottom, OL); g.px(x1 + 3, bottom, OL);
  }
}

/** drop shadow under an eave: a soft purple-ish line across a wall */
function eaveShadow(g: G, x: number, y: number, w: number, c: string) { g.hl(x, x + w - 1, y, c); }

/** stone blocks */
function bricks(g: G, x: number, y: number, w: number, h: number, r: Ramp, bw = 8, bh = 4, seed = 1) {
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const row = Math.floor(j / bh), bj = j % bh;
      const off = row % 2 ? bw >> 1 : 0;
      const col = Math.floor((i + off) / bw), bi = (i + off) % bw;
      const v = hash(col + seed * 31, row + seed * 17);
      let c = v < 0.2 ? r[0] : v > 0.85 ? r[2] : r[1];
      if (bj === bh - 1 || bi === bw - 1) c = r[3];
      else if (bj === 0 && v < 0.4) c = r[0];
      g.px(x + i, y + j, c);
    }
}

function bitmap(g: G, x: number, y: number, rows: string[], s: number, c: string, shadow?: string) {
  rows.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch !== "#") return;
    if (shadow) g.rect(x + i * s + 1, y + j * s + 1, s, s, shadow);
  }));
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === "#") g.rect(x + i * s, y + j * s, s, s, c); }));
}

function cross(g: G, cx: number, top: number, size: number, c: string) {
  g.vl(cx, top, top + size, c);
  g.hl(cx - (size >> 2) - 1, cx + (size >> 2) + 1, top + (size >> 2) + 1, c);
}

// ── CATHEDRAL ── León Cathedral: white baroque, twin bell towers, a roof full of little domes ─────────────────────
const cathedral: BuildingArt = (b, X, Y, W, H) => {
  const g = new G(b, X, Y, W, H);
  const cx = doorCx("cathedral", W / 2);
  const W5 = WHITE;

  // nave roof (the famous white walkable roof), seen from above
  const rx0 = 40, rx1 = W - 41, ry0 = 4, ry1 = 128;
  const RW = ["#f8f2ea", "#e2dad2", "#cdc3c6", "#afa5c0"];
  g.shape(rx0, ry0, rx1, ry1, (x, y) => x >= rx0 && x <= rx1 && y >= ry0 && y <= ry1, (x, y) => {
    // parapet rim
    if (y <= ry0 + 2 || x <= rx0 + 2) return y === ry0 + 2 && x > rx0 + 2 ? RW[2] : x === rx0 + 2 && y > ry0 + 2 ? RW[2] : W5[0];
    if (x >= rx1 - 2) return x === rx1 - 2 ? RW[2] : RW[3];
    // bays
    const by = (y - ry0) % 28;
    if (by === 0) return RW[2];
    if (by === 1) return RW[0];
    if (by === 2) return RW[2];
    return by > 25 ? RW[2] : RW[1];
  });
  // buttress ribs down the roof sides
  for (let y = ry0 + 28; y < ry1 - 4; y += 28) { g.rect(rx0 + 3, y - 1, 6, 3, W5[0]); g.hl(rx0 + 3, rx0 + 8, y + 2, RW[3]); g.rect(rx1 - 8, y - 1, 6, 3, RW[2]); }
  // balustrade along the front of the roof
  for (let x = rx0 + 3; x <= rx1 - 3; x++) {
    g.px(x, ry1 - 12, W5[0]); g.px(x, ry1 - 11, RW[3]);
    for (let y = ry1 - 10; y <= ry1 - 6; y++) g.px(x, y, (x - rx0) % 3 === 0 ? RW[3] : x % 3 === 1 ? W5[0] : W5[1]);
    g.px(x, ry1 - 5, RW[2]);
  }
  // little domes (with soft shadows on the roof)
  const smallDomes: [number, number][] = [[72, 22], [W - 73, 22], [72, 50], [W - 73, 50], [72, 78], [W - 73, 78], [100, 92], [W - 101, 92]];
  for (const [dx, dy] of smallDomes) {
    g.shape(dx - 6, dy, dx + 10, dy + 9, (x, y) => ((x - dx - 2) / 8) ** 2 + ((y - dy - 3) / 5) ** 2 <= 1, () => RW[3], null);
    sphere(g, dx, dy, 7, 6, W5, dy + 3);
    g.rect(dx - 7, dy + 4, 15, 3, W5[2]); g.frame(dx - 8, dy + 3, 17, 5, OL); g.hl(dx - 7, dx + 7, dy + 4, W5[0]);
    g.px(dx, dy - 7, GOLD[1]); g.px(dx, dy - 8, GOLD[2]);
  }
  // main dome with drum and lantern
  const mdx = Math.round(cx), mdy = 50;
  g.shape(mdx - 22, mdy - 4, mdx + 34, mdy + 32, (x, y) => ((x - mdx - 6) / 28) ** 2 + ((y - mdy - 12) / 18) ** 2 <= 1, () => RW[3], null);
  g.rect(mdx - 25, mdy + 2, 51, 14, W5[1]);
  for (let i = -24; i <= 24; i += 6) { g.vl(mdx + i, mdy + 4, mdy + 14, W5[2]); g.rect(mdx + i + 2, mdy + 6, 2, 5, GLASS[0]); }
  g.vl(mdx - 24, mdy + 3, mdy + 14, W5[0]);
  g.rect(mdx + 18, mdy + 3, 7, 12, W5[3]);
  g.frame(mdx - 26, mdy + 1, 53, 16, OL);
  g.hl(mdx - 25, mdx + 25, mdy + 15, W5[3]);
  sphere(g, mdx, mdy + 2, 24, 22, W5, mdy + 2);
  // dome ribs
  for (const k of [-14, 0, 14]) g.line(mdx + k * 0.3, mdy - 19, mdx + k, mdy + 1, W5[2]);
  g.rect(mdx - 4, mdy - 28, 9, 9, W5[1]); g.frame(mdx - 4, mdy - 28, 9, 9, OL); g.rect(mdx - 1, mdy - 26, 3, 4, GLASS[0]);
  g.vl(mdx - 3, mdy - 27, mdy - 21, W5[0]);
  sphere(g, mdx, mdy - 28, 4, 3, W5, mdy - 28);
  cross(g, mdx, mdy - 40, 9, GOLD[2]); g.vl(mdx, mdy - 40, mdy - 32, GOLD[1]);

  // central facade
  const fx0 = 56, fx1 = W - 57, fy0 = 124, fy1 = H - 1;
  g.rect(fx0, fy0, fx1 - fx0 + 1, fy1 - fy0 + 1, W5[1]);
  g.hl(fx0, fx1, fy0 + 6, W5[3]); g.hl(fx0, fx1, fy0 + 7, W5[2]);
  g.rect(fx0, fy1 - 5, fx1 - fx0 + 1, 5, W5[2]); g.hl(fx0, fx1, fy1 - 5, W5[0]); g.hl(fx0, fx1, fy1, OL);
  // cornice
  g.rect(fx0, fy0, fx1 - fx0 + 1, 6, W5[0]); g.hl(fx0, fx1, fy0, OL); g.hl(fx0, fx1, fy0 + 4, W5[2]); g.hl(fx0, fx1, fy0 + 5, OL);
  // baroque pediment (scrolled gable) above the door
  const pcx = cx, ptop = 92, pbot = fy0;
  const hw = (y: number) => {
    const t = (y - ptop) / (pbot - ptop);
    if (t < 0.35) return 14 + Math.sqrt(Math.max(0, t / 0.35)) * 4 - (t < 0.08 ? 3 : 0);
    return 18 + ((t - 0.35) / 0.65) ** 1.6 * 34;
  };
  g.shape(Math.round(pcx - 54), ptop, Math.round(pcx + 54), pbot, (x, y) => y >= ptop && y <= pbot && Math.abs(x - pcx + 0.5) <= hw(y), (x, y) => {
    const e = hw(y) - Math.abs(x - pcx + 0.5);
    if (e < 2) return x < pcx ? W5[1] : W5[2];
    return e < 4 && x > pcx ? W5[1] : W5[0];
  });
  // scroll volutes
  for (const s of [-1, 1]) { sphere(g, pcx + s * 22, ptop + 14, 3, 3, W5); }
  // oculus + cross
  sphere(g, pcx, ptop + 14, 6, 6, [GLASS[2], GLASS[1], GLASS[0], OLD]);
  g.px(pcx - 2, ptop + 11, "#c8d8f0");
  g.hl(pcx - 6, pcx + 6, ptop + 14, W5[2]); g.vl(pcx, ptop + 8, ptop + 20, W5[2]);
  sphere(g, pcx, ptop + 14, 6, 6, [GLASS[2], GLASS[1], GLASS[0], OLD]);
  g.hl(pcx - 5, pcx + 5, ptop + 14, OLD); g.vl(pcx, ptop + 9, ptop + 19, OLD); g.px(pcx - 2, ptop + 11, "#c8d8f0");
  cross(g, pcx, ptop - 12, 11, OL); g.vl(pcx, ptop - 11, ptop - 2, GOLD[1]); g.hl(pcx - 3, pcx + 3, ptop - 8, GOLD[1]);
  // pilasters
  const pil = (x: number, top: number, bot: number) => {
    g.rect(x, top, 6, bot - top, W5[1]); g.vl(x + 1, top, bot - 1, W5[0]); g.vl(x + 4, top, bot - 1, W5[2]);
    g.vl(x, top, bot - 1, W5[3]); g.vl(x + 5, top, bot - 1, W5[3]);
    g.rect(x - 1, top, 8, 3, W5[0]); g.hl(x - 1, x + 6, top + 2, W5[3]); g.frame(x - 1, top - 1, 8, 4, OL);
  };
  for (const px of [fx0 + 4, cx - 30, cx + 24, fx1 - 9]) pil(Math.round(px), fy0 + 9, fy1 - 5);
  // niches with saints
  for (const nx of [Math.round((fx0 + 10 + cx - 31) / 2), Math.round((cx + 30 + fx1 - 9) / 2)]) {
    g.shape(nx - 7, 136, nx + 7, 166, (x, y) => y >= 136 && y <= 166 && Math.abs(x - nx) <= 7 && (y > 143 || (x - nx) ** 2 + (y - 143) ** 2 <= 49),
      (x, y) => (y < 146 ? W5[3] : W5[2]), OL);
    g.rect(nx - 2, 145, 5, 3, W5[0]); g.rect(nx - 3, 148, 7, 14, W5[0]); g.vl(nx + 2, 148, 161, W5[2]); g.vl(nx + 3, 149, 161, W5[2]);
    g.frame(nx - 3, 144, 7, 19, OL); g.px(nx - 3, 144, W5[3]); g.px(nx + 3, 144, W5[3]);
    g.rect(nx - 8, 166, 17, 2, W5[0]); g.hl(nx - 8, nx + 8, 168, OL);
    // window above niche
    grilleWindow(g, nx - 3, 172, 7, 8, W5, false, true);
  }
  // window above the door
  grilleWindow(g, Math.round(cx) - 5, 131, 10, 8, W5, false, true);
  // main door: big arch with wooden doors and steps
  doorway(g, cx, fy1 - 3, 30, 40, { arch: true, trim: [W5[0], W5[2]], wood: WOOD });
  for (let s = 0; s < 3; s++) {
    const y = fy1 - 2 + s, half = 21 + s * 3;
    g.hl(cx - half, cx + half - 1, y, s === 2 ? W5[2] : W5[0]);
    g.px(cx - half, y, OL); g.px(cx + half - 1, y, OL);
  }
  g.hl(cx - 15, cx + 14, fy1 - 3, W5[3]);

  // bell towers
  const tower = (tx: number) => {
    const tw = 56, tc = tx + tw / 2 - 0.5;
    // base stage
    const stage = (x0: number, x1: number, y0: number, y1: number) => {
      g.rect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, W5[1]);
      g.vl(x0 + 1, y0, y1, W5[0]);
      g.rect(x1 - 3, y0, 3, y1 - y0 + 1, W5[2]);
      g.vl(x0, y0, y1, OL); g.vl(x1, y0, y1, OL);
      // quoins
      for (let y = y0 + 4; y < y1 - 2; y += 8) { g.hl(x0 + 1, x0 + 4, y, W5[2]); g.hl(x1 - 4, x1 - 1, y, W5[3]); }
    };
    const ledge = (x0: number, x1: number, y: number) => {
      g.rect(x0, y, x1 - x0 + 1, 5, W5[0]);
      g.hl(x0, x1, y + 3, W5[2]);
      g.frame(x0, y, x1 - x0 + 1, 5, OL);
      g.hl(x0 + 2, x1 - 2, y + 5, W5[3]);
    };
    stage(tx + 2, tx + tw - 3, 134, H - 1);
    g.rect(tx + 2, H - 6, tw - 4, 5, W5[2]); g.hl(tx + 2, tx + tw - 3, H - 6, W5[0]); g.hl(tx + 2, tx + tw - 3, H - 1, OL);
    g.vl(tx + 2, 134, H - 1, OL); g.vl(tx + tw - 3, 134, H - 1, OL);
    grilleWindow(g, Math.round(tc) - 5, 150, 11, 16, W5, false, true);
    // mid stage
    stage(tx + 5, tx + tw - 6, 92, 133);
    sphere(g, Math.round(tc), 110, 7, 7, [GOLD[0], W5[0], W5[2], W5[3]]);
    // clock face
    g.px(Math.round(tc), 106, OL); g.vl(Math.round(tc), 106, 110, OL); g.hl(Math.round(tc), Math.round(tc) + 3, 110, OL);
    g.shape(Math.round(tc) - 4, 120, Math.round(tc) + 4, 131, (x, y) => Math.abs(x - tc) <= 4 && y <= 131 && (y > 124 || (x - tc) ** 2 + (y - 124) ** 2 <= 17), () => GLASS[0]);
    ledge(tx, tx + tw - 1, 129);
    // belfry
    stage(tx + 9, tx + tw - 10, 52, 91);
    g.shape(Math.round(tc) - 9, 58, Math.round(tc) + 9, 88, (x, y) => Math.abs(x - tc) <= 9 && y >= 58 && y <= 88 && (y > 67 || (x - tc) ** 2 + (y - 67) ** 2 <= 90),
      (x, y) => (y < 64 ? OLD : y < 84 ? "#4a3648" : "#5a4458"), OL);
    // bell
    const bx = Math.round(tc);
    g.shape(bx - 6, 66, bx + 6, 78, (x, y) => y >= 66 && y <= 78 && Math.abs(x - bx) <= 2 + (y - 66) * 0.36 + (y > 76 ? 1 : 0), (x) => (x < bx - 2 ? GOLD[0] : x < bx + 2 ? GOLD[1] : GOLD[2]));
    g.px(bx, 79, GOLD[3]); g.hl(bx - 1, bx + 1, 65, OL);
    g.hl(bx - 9, bx + 9, 84, W5[2]); g.rect(bx - 10, 85, 21, 4, W5[1]); g.frame(bx - 10, 84, 21, 5, OL);
    for (let i = bx - 8; i <= bx + 8; i += 3) g.vl(i, 85, 87, W5[3]);
    ledge(tx + 3, tx + tw - 4, 88);
    // cupola
    ledge(tx + 7, tx + tw - 8, 48);
    sphere(g, bx, 48, 17, 18, W5, 47);
    for (const k of [-9, 0, 9]) g.line(bx + k * 0.2, 31, bx + k, 46, W5[2]);
    g.rect(bx - 4, 18, 9, 11, W5[1]); g.vl(bx - 3, 18, 28, W5[0]); g.vl(bx + 3, 18, 28, W5[3]); g.frame(bx - 4, 18, 9, 11, OL);
    g.rect(bx - 1, 21, 3, 5, OLD);
    sphere(g, bx, 18, 5, 4, W5, 18);
    cross(g, bx, 3, 10, OL); g.vl(bx, 4, 12, GOLD[1]); g.hl(bx - 2, bx + 2, 6, GOLD[1]);
  };
  tower(0);
  tower(W - 56);
  // soft shadows the towers cast on the facade
  g.vl(fx0, fy0 + 6, fy1 - 1, W5[3]); g.vl(fx0 + 1, fy0 + 6, fy1 - 6, W5[2]);
};

// ── PH BURGERS ── teal colonial shop, red-and-white awning, PH sign with a burger on the roof ───────────────────
const phburgers: BuildingArt = (b, X, Y, W, H) => {
  const g = new G(b, X, Y, W, H);
  const cx = doorCx("phburgers", W / 2);
  const roofH = 66;
  hipRoof(g, 0, 4, W, roofH - 4, TERRA, 22, 14);
  // facade
  const fy = roofH;
  wallFace(g, 2, fy, W - 4, H - fy, TEAL, STONE, 5);
  eaveShadow(g, 2, fy + 2, W - 4, TEAL[3]);
  // decorative tile band (azulejos) under the eave
  for (let i = 4; i < W - 4; i += 4) { g.px(i, fy + 4, YELLOW[1]); g.px(i + 2, fy + 4, RED[1]); }
  g.hl(3, W - 4, fy + 5, TEAL[2]);
  // upper windows with grilles
  for (const wx of [16, 50, W - 66, W - 32]) grilleWindow(g, wx, fy + 10, 14, 11, WHITE, true);
  // awning: red and white stripes, scalloped
  const ay0 = fy + 30, ay1 = fy + 42;
  for (let y = ay0; y <= ay1; y++)
    for (let x = 4; x < W - 4; x++) {
      const stripe = Math.floor((x - 4) / 6) % 2 === 0;
      let c = stripe ? RED[1] : WHITE[0];
      if (y === ay0 + 1) c = stripe ? RED[0] : "#ffffff";
      if (y >= ay1 - 2) c = stripe ? RED[2] : WHITE[2];
      g.px(x, y, c);
    }
  g.hl(4, W - 5, ay0, OL); g.vl(4, ay0, ay1, OL); g.vl(W - 5, ay0, ay1, OL);
  for (let x = 4; x < W - 4; x++) {
    const k = (x - 4) % 6;
    const scallop = k === 0 || k === 5 ? 0 : k === 1 || k === 4 ? 1 : 2;
    const stripe = Math.floor((x - 4) / 6) % 2 === 0;
    for (let s = 0; s < scallop; s++) g.px(x, ay1 + 1 + s, stripe ? RED[2] : WHITE[2]);
    g.px(x, ay1 + 1 + scallop, OL);
    g.px(x, ay1 + 2 + scallop, TEAL[3]);
  }
  // shop windows with a counter and burgers inside
  const sw = (x0: number, x1: number) => {
    const y0 = ay1 + 7, y1 = H - 9;
    g.rect(x0 - 2, y0 - 2, x1 - x0 + 5, y1 - y0 + 5, WHITE[0]);
    g.frame(x0 - 3, y0 - 3, x1 - x0 + 7, y1 - y0 + 7, OL);
    g.rect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, LIT[1]);
    g.rect(x0, y0, x1 - x0 + 1, 3, LIT[0]);
    g.rect(x0, y1 - 6, x1 - x0 + 1, 7, WOOD[1]); g.hl(x0, x1, y1 - 6, WOOD[0]); g.hl(x0, x1, y1 - 4, WOOD[2]);
    // little burgers on the counter
    for (let x = x0 + 4; x + 4 <= x1 - 2; x += 10) {
      g.rect(x, y1 - 10, 6, 2, GOLD[2]); g.hl(x, x + 5, y1 - 10, GOLD[1]); g.hl(x, x + 5, y1 - 8, GREEN[1]);
      g.hl(x, x + 5, y1 - 7, WOOD[3]);
    }
    // reflections and mullions
    g.line(x0 + 2, y0 + 8, x0 + 8, y0 + 2, "#fffbe0");
    g.line(x0 + 4, y0 + 8, x0 + 10, y0 + 2, "#fffbe0");
    for (let x = x0 + 13; x < x1; x += 14) g.vl(x, y0, y1, WHITE[2]);
    g.hl(x0 - 3, x1 + 3, y1 + 3, WHITE[2]);
  };
  sw(12, Math.round(cx) - 20);
  sw(Math.round(cx) + 20, W - 14);
  // door (open, warm inside)
  doorway(g, cx, H - 1, 22, 30, { open: true, trim: [WHITE[0], WHITE[2]], wood: TEAL });
  // planters
  for (const px of [Math.round(cx) - 17, Math.round(cx) + 15]) {
    g.rect(px, H - 7, 4, 5, TERRA[2]); g.hl(px, px + 3, H - 7, TERRA[0]); g.frame(px - 1, H - 8, 6, 7, OL);
    sphere(g, px + 1, H - 11, 3, 3, GREEN); g.px(px + 1, H - 12, FLOWERS[0]);
  }

  // rooftop billboard on posts: PH + burger (burger lives exactly in BURGER_SIGN)
  const bs = BURGER_SIGN;
  const bx0 = 56, bx1 = bs.x + bs.w + 4, by0 = 6, by1 = bs.y + bs.h + 3;
  for (const px of [bx0 + 10, bx1 - 12]) { g.rect(px, by1, 4, 12, WOOD[2]); g.vl(px, by1, by1 + 11, WOOD[1]); g.frame(px - 1, by1, 6, 13, OL); g.hl(px - 2, px + 5, by1 + 13, TERRA[5]); }
  g.rect(bx0, by0, bx1 - bx0 + 1, by1 - by0 + 1, "#6e3e2c");
  g.rect(bx0 + 2, by0 + 2, bx1 - bx0 - 3, by1 - by0 - 3, "#5a3230");
  g.hl(bx0 + 1, bx1 - 1, by0 + 1, WOOD[1]);
  g.frame(bx0, by0, bx1 - bx0 + 1, by1 - by0 + 1, OL);
  g.hl(bx0 + 1, bx1 - 1, by1 + 1, TERRA[5]);
  // bulbs along the frame
  for (let x = bx0 + 3; x < bx1 - 1; x += 6) { g.px(x, by0 + 1, GOLD[0]); g.px(x, by1 - 1, GOLD[1]); }
  const P = ["####.", "##.##", "##.##", "####.", "##...", "##...", "##..."];
  const Hh = ["##.##", "##.##", "##.##", "#####", "##.##", "##.##", "##.##"];
  const lx = Math.round((bx0 + bs.x) / 2) - 14;
  bitmap(g, lx, by0 + 6, P, 2, "#fff1d2", OLD);
  bitmap(g, lx + 15, by0 + 6, Hh, 2, "#fff1d2", OLD);
  g.hl(lx, lx + 1, by0 + 6, "#ffffff"); g.hl(lx + 15, lx + 16, by0 + 6, "#ffffff");
  // the burger
  const ox = bs.x, oy = bs.y;
  const bun = ["#f6c878", "#e8a050", "#c0702e"];
  g.shape(ox + 1, oy + 1, ox + 20, oy + 8, (x, y) => y >= oy + 1 && y <= oy + 8 && ((x - ox - 10.5) / 10) ** 2 + ((y - oy - 8.5) / 7.5) ** 2 <= 1,
    (x, y) => ((x - ox) < 8 && (y - oy) < 5 ? bun[0] : (x - ox) > 15 || (y - oy) > 6 ? bun[2] : bun[1]));
  for (const [sx, sy] of [[6, 4], [10, 3], [14, 4], [8, 6], [13, 6]]) g.px(ox + sx, oy + sy, "#fff1d2");
  for (let x = ox + 1; x <= ox + 20; x++) { g.px(x, oy + 9, (x - ox) % 3 === 0 ? GREEN[2] : GREEN[0]); g.px(x, oy + 10, (x - ox) % 3 === 1 ? GREEN[2] : GREEN[1]); }
  g.px(ox, oy + 9, OL); g.px(ox + 21, oy + 9, OL);
  g.hl(ox + 1, ox + 20, oy + 11, GOLD[1]);
  for (const dx of [4, 12, 17]) g.px(ox + dx, oy + 12, GOLD[1]);
  g.rect(ox + 1, oy + 12, 20, 2, "#7a4430"); g.hl(ox + 2, ox + 19, oy + 12, "#9a5a3a");
  for (const dx of [4, 12, 17]) g.px(ox + dx, oy + 12, GOLD[1]);
  g.hl(ox + 1, ox + 20, oy + 14, "#5a3028");
  g.shape(ox + 1, oy + 14, ox + 20, oy + 17, (x, y) => y >= oy + 15 && y <= oy + 17 && x >= ox + 1 && x <= ox + 20 && !(y === oy + 17 && (x === ox + 1 || x === ox + 20)),
    (x, y) => (y === oy + 15 ? bun[1] : bun[2]));
  g.vl(ox, oy + 11, oy + 14, OL); g.vl(ox + 21, oy + 11, oy + 14, OL);
};

// ── COBBLESTONE ── ruined stone courtyard, crate stacks, a painted B, entrance through the arch ─────────────────
const cobblestone: BuildingArt = (b, X, Y, W, H) => {
  const g = new G(b, X, Y, W, H);
  const cx = doorCx("cobblestone", W / 2);
  const SAND = ["#e8c890", "#d4ac74", "#b88a5c", "#8e664e"];
  const wallTop = (x: number, y: number, w: number, h: number) => {
    g.rect(x, y, w, h, STONE[0]);
    for (let i = 0; i < w; i += 6) g.vl(x + i, y, y + h - 1, STONE[1]);
    g.frame(x, y, w, h, OL);
  };
  // courtyard floor
  g.rect(0, 0, W, H, SAND[1]);
  for (let j = 0; j < H; j += 8) for (let i = (j / 8) % 2 ? 4 : 0; i < W; i += 16) {
    if (hash(i, j) < 0.5) { g.rect(i + 1, j + 1, 12, 5, SAND[0]); g.hl(i + 1, i + 12, j + 6, SAND[2]); }
  }
  // back wall (face) with a broken top
  const bwTop = 8, bwBot = 34;
  bricks(g, 10, bwTop, W - 20, bwBot - bwTop, STONE, 10, 5, 3);
  for (let x = 10; x < W - 10; x++) {
    const notch = x > 14 && x < W - 15 && hash(x >> 3, 9) < 0.3 ? 2 : 0;
    for (let y = 2 + notch; y < bwTop; y++) g.px(x, y, y === 2 + notch ? OL : y === bwTop - 1 ? STONE[2] : (x >> 2) % 3 === 0 ? STONE[1] : STONE[0]);
  }
  g.hl(10, W - 11, bwBot, OL);
  g.rect(10, bwBot + 1, W - 20, 4, SAND[3]); g.rect(10, bwBot + 5, W - 20, 2, SAND[2]);
  // side walls (tops seen from above)
  wallTop(0, 2, 10, H - 40);
  wallTop(W - 10, 2, 10, H - 40);
  g.vl(10, bwBot + 1, H - 40, SAND[3]); g.vl(11, bwBot + 1, H - 40, SAND[2]);
  // ivy on the back wall
  for (const [ix, len] of [[22, 14], [26, 9], [W - 30, 18], [W - 26, 10]]) for (let y = 3; y < 3 + len; y++) {
    g.px(ix + ((y >> 1) % 2), y, y % 3 ? GREEN[1] : GREEN[2]); g.px(ix + 1 + ((y >> 1) % 2), y, GREEN[0]);
  }
  // crates
  const crate = (x: number, y: number, s: number) => {
    const top = Math.round(s * 0.4);
    g.rect(x, y, s, top, WOOD[0]); // top face
    g.hl(x + 1, x + s - 2, y + (top >> 1), WOOD[1]);
    g.rect(x, y + top, s, s - top, WOOD[1]); // front face
    g.frame(x + 1, y + top + 1, s - 2, s - top - 2, WOOD[2]);
    g.line(x + 2, y + s - 3, x + s - 3, y + top + 2, WOOD[0]);
    g.line(x + 2, y + s - 2, x + s - 2, y + top + 2, WOOD[2]);
    g.frame(x, y, s, s, OL);
    g.hl(x + 1, x + s - 2, y + top, OL);
    g.vl(x + s - 2, y + top + 1, y + s - 2, WOOD[3]);
  };
  // ground shadows
  g.rect(18, 78, 44, 4, SAND[3]); g.rect(W - 46, 76, 30, 4, SAND[3]);
  crate(16, 58, 22); crate(38, 58, 22); crate(26, 38, 22);
  crate(W - 48, 54, 24); crate(W - 40, 40, 16);
  // barrel
  g.rect(W - 64, 66, 12, 12, WOOD[1]); g.vl(W - 63, 66, 77, WOOD[0]); g.vl(W - 54, 66, 77, WOOD[2]);
  g.hl(W - 64, W - 53, 69, GREY[3]); g.hl(W - 64, W - 53, 74, GREY[3]);
  g.frame(W - 64, 64, 12, 15, OL); g.rect(W - 63, 65, 10, 2, WOOD[0]);
  // front wall: top cap then face, arch in the middle
  const fwTop = 88, fwFace = 94;
  const ax0 = Math.round(cx) - 18, ax1 = Math.round(cx) + 17, ar = 18, ay = fwFace + 14;
  const inArch = (x: number, y: number) => x >= ax0 && x <= ax1 && (y >= ay || (x - cx + 0.5) ** 2 + (y - ay) ** 2 <= ar * ar);
  const inArchOut = (x: number, y: number) => x >= ax0 - 5 && x <= ax1 + 5 && (y >= ay || (x - cx + 0.5) ** 2 + (y - ay) ** 2 <= (ar + 5) ** 2);
  for (let x = 0; x < W; x++) {
    if (inArch(x, fwTop + 2)) continue;
    const notch = (x < 14 || x > W - 15) ? 0 : hash(x >> 2, 5) < 0.25 ? 2 : 0;
    for (let y = fwTop + notch; y < fwFace; y++) g.px(x, y, y === fwTop + notch ? OL : (x >> 2) % 3 === 0 ? STONE[1] : STONE[0]);
  }
  bricks(g, 0, fwFace, W, H - fwFace, STONE, 12, 6, 7);
  g.hl(0, W - 1, fwFace, STONE[3]);
  g.vl(0, fwTop, H - 1, OL); g.vl(W - 1, fwTop, H - 1, OL); g.hl(0, W - 1, H - 1, OL);
  g.vl(1, fwFace, H - 2, STONE[0]); g.vl(W - 2, fwFace, H - 2, STONE[3]);
  // voussoirs
  g.shape(ax0 - 5, ay - ar - 5, ax1 + 5, H - 1, (x, y) => inArchOut(x, y) && !inArch(x, y), (x, y) => {
    const a = Math.atan2(y - ay, x - cx + 0.5);
    const k = Math.floor((a + Math.PI) / (Math.PI / 9));
    if (y >= ay) return (y - ay) % 6 === 5 ? STONE[3] : x < cx ? STONE[0] : STONE[2];
    return k % 2 ? STONE[0] : STONE[1];
  });
  // through the arch: the courtyard and its floor
  g.shape(ax0, ay - ar, ax1, H - 1, (x, y) => inArch(x, y) && y <= H - 1, (x, y) => {
    if (y < fwFace + 6) return SAND[3];
    return (x + y) % 9 === 0 ? SAND[2] : SAND[1];
  }, null);
  g.hl(ax0, ax1, H - 1, SAND[2]);
  for (let y = ay - ar; y < H; y++) for (let x = ax0; x <= ax1; x++) if (inArch(x, y) && !inArch(x, y - 1)) { g.px(x, y, OL); g.px(x, y + 1, SAND[3]); }
  g.vl(ax0, ay, H - 1, SAND[3]);
  // painted B (bombsite) on the front wall
  const B = ["#####.", "##..##", "##..##", "#####.", "##..##", "##..##", "#####."];
  const bx = ax1 + 14, by = fwFace + 9;
  bitmap(g, bx, by, B, 2, RED[1], RED[3]);
  g.px(bx + 1, by + 14, RED[2]); g.px(bx + 1, by + 15, RED[2]); g.px(bx + 7, by + 14, RED[2]);
  g.hl(bx, bx + 1, by, RED[0]);
  // little painted arrow on the left wall
  const ax = 18, ayy = fwFace + 14;
  g.hl(ax, ax + 12, ayy, RED[1]); g.hl(ax, ax + 12, ayy + 1, RED[1]);
  g.line(ax + 9, ayy - 3, ax + 12, ayy, RED[1]); g.line(ax + 9, ayy + 4, ax + 12, ayy + 1, RED[1]);
  // ivy on the front wall
  for (const [ix, len] of [[6, 16], [W - 10, 12]]) for (let y = fwTop + 1; y < fwTop + len; y++) {
    g.px(ix + ((y >> 1) % 2), y, y % 3 ? GREEN[1] : GREEN[2]); g.px(ix + 1 + ((y >> 1) % 2), y, GREEN[0]);
  }
  // fallen stones
  g.rect(ax0 - 10, H - 5, 4, 3, STONE[2]); g.frame(ax0 - 11, H - 6, 6, 5, OL);
};

// ── HERO ACADEMY ── stone training hall with a blue slate roof, banners with crossed swords and a staff ──────────
const academy: BuildingArt = (b, X, Y, W, H) => {
  const g = new G(b, X, Y, W, H);
  const cx = doorCx("academy", W / 2);
  const roofH = 78;
  slateRoof(g, 0, 10, W, roofH - 10, 30, 18);
  // bell cupola on the ridge
  const ccx = Math.round(cx);
  g.rect(ccx - 9, 14, 18, 16, STONE[1]); g.vl(ccx - 8, 14, 29, STONE[0]); g.rect(ccx + 5, 14, 3, 16, STONE[2]);
  g.frame(ccx - 9, 14, 18, 16, OL);
  g.shape(ccx - 4, 17, ccx + 4, 29, (x, y) => Math.abs(x - ccx) <= 4 && y <= 29 && y >= 17 && (y > 21 || (x - ccx) ** 2 + (y - 21) ** 2 <= 17), () => OLD);
  g.shape(ccx - 2, 22, ccx + 2, 27, (x, y) => Math.abs(x - ccx) <= 1 + (y - 22) * 0.3 && y >= 22 && y <= 27, (x) => (x < ccx ? GOLD[0] : GOLD[2]), null);
  g.shape(ccx - 11, 2, ccx + 11, 14, (x, y) => y <= 14 && Math.abs(x - ccx) <= 11 - (14 - y) * 0.85, (x) => (x < ccx - 2 ? SLATE[1] : x < ccx + 4 ? SLATE[2] : SLATE[4]));
  g.vl(ccx, 0, 3, OL); g.px(ccx + 1, 0, RED[1]); g.px(ccx + 2, 0, RED[1]); g.px(ccx + 1, 1, RED[2]);
  // corner pennants
  for (const fx of [6, W - 7]) { g.vl(fx, 12, 22, OL); g.rect(fx + 1, 12, 5, 3, RED[1]); g.px(fx + 1, 12, RED[0]); g.px(fx + 6, 13, RED[1]); }
  // facade: cut stone
  const fy = roofH;
  bricks(g, 2, fy, W - 4, H - fy, GREY, 12, 5, 11);
  g.vl(2, fy, H - 1, OL); g.vl(W - 3, fy, H - 1, OL); g.vl(3, fy, H - 1, GREY[0]); g.vl(W - 4, fy, H - 1, GREY[3]);
  g.hl(2, W - 3, fy, GREY[4]); g.hl(2, W - 3, fy + 1, GREY[3]);
  g.rect(2, H - 5, W - 4, 4, GREY[3]); g.hl(2, W - 3, H - 5, GREY[1]); g.hl(2, W - 3, H - 1, OL);
  // portico gable over the door
  const gtop = 50, gbot = fy + 8;
  g.shape(ccx - 38, gtop, ccx + 38, gbot, (x, y) => y >= gtop && y <= gbot && Math.abs(x - ccx + 0.5) <= 6 + (y - gtop) * 1.15, (x, y) => {
    const e = 6 + (y - gtop) * 1.15 - Math.abs(x - ccx + 0.5);
    if (e < 3) return x < ccx ? SLATE[1] : SLATE[4];
    if (y > gbot - 4) return GREY[2];
    return x < ccx ? GREY[0] : GREY[1];
  });
  g.hl(ccx - 37, ccx + 37, gbot - 3, OL);
  // crossed swords emblem in the gable
  const ey = gtop + 16;
  sphere(g, ccx, ey, 8, 7, [SLATE[1], SLATE[2], SLATE[3], SLATE[4]]);
  g.line(ccx - 5, ey + 4, ccx + 5, ey - 5, "#ffffff"); g.line(ccx + 5, ey + 4, ccx - 5, ey - 5, "#ffffff");
  g.line(ccx - 4, ey + 4, ccx + 5, ey - 4, GREY[2]); g.line(ccx + 4, ey + 4, ccx - 5, ey - 4, GREY[2]);
  g.hl(ccx - 6, ccx - 3, ey + 2, GOLD[1]); g.hl(ccx + 3, ccx + 6, ey + 2, GOLD[1]);
  // columns
  for (const px of [ccx - 32, ccx + 27]) {
    g.rect(px, fy + 6, 6, H - fy - 11, WHITE[1]); g.vl(px + 1, fy + 6, H - 6, WHITE[0]); g.vl(px + 4, fy + 6, H - 6, WHITE[3]);
    g.vl(px, fy + 6, H - 6, OL); g.vl(px + 5, fy + 6, H - 6, OL);
    g.rect(px - 1, fy + 5, 8, 3, WHITE[0]); g.frame(px - 2, fy + 4, 10, 4, OL);
    g.rect(px - 1, H - 7, 8, 2, WHITE[2]); g.frame(px - 2, H - 8, 10, 4, OL);
  }
  // tall arched windows
  for (const wx of [16, W - 30]) grilleWindow(g, wx, fy + 14, 12, 22, GREY, false, true);
  // banners: crossed swords (left) and a staff (right)
  const banner = (x: number, col: Ramp, kind: "swords" | "staff") => {
    const y0 = fy + 4, y1 = H - 16, w = 14;
    g.rect(x - 2, y0 - 1, w + 4, 2, WOOD[2]); g.frame(x - 3, y0 - 2, w + 6, 4, OL);
    g.shape(x, y0 + 1, x + w - 1, y1, (xx, yy) => xx >= x && xx < x + w && yy >= y0 + 1 && yy <= y1 - Math.max(0, 3 - Math.abs(xx - x - w / 2 + 0.5) * 0.8) * 1.5 + 0,
      (xx) => (xx < x + 3 ? col[0] : xx > x + w - 4 ? col[2] : col[1]));
    g.hl(x + 1, x + w - 2, y0 + 3, GOLD[1]);
    const ex = x + (w >> 1), eyy = y0 + 14;
    if (kind === "swords") {
      g.line(ex - 4, eyy + 4, ex + 3, eyy - 4, GREY[0]); g.line(ex + 3, eyy + 4, ex - 4, eyy - 4, GREY[0]);
      g.hl(ex - 4, ex - 2, eyy + 2, GOLD[1]); g.hl(ex + 1, ex + 3, eyy + 2, GOLD[1]);
    } else {
      g.vl(ex, eyy - 5, eyy + 6, WOOD[0]); g.vl(ex - 1, eyy - 3, eyy + 6, WOOD[2]);
      sphere(g, ex, eyy - 6, 2, 2, ["#e0f8ff", "#7fd8f0", "#3a9ac8", "#2a5a98"]);
    }
  };
  banner(ccx - 54, RED, "swords");
  banner(ccx + 41, ["#8a9ae8", "#5a62c8", "#3a3e98", "#2a2a68"], "staff");
  // door
  doorway(g, cx, H - 1, 24, 32, { open: true, arch: true, trim: [GREY[0], GREY[2]], wood: WOOD });
  g.hl(ccx - 16, ccx + 15, H - 1, GREY[0]);
};

// ── YOUR HOME (inn) ── cosy timber cottage with a chimney, warm windows and flower boxes ────────────────────────
const inn: BuildingArt = (b, X, Y, W, H) => {
  const g = new G(b, X, Y, W, H);
  const cx = doorCx("inn", W / 2);
  const roofH = 64;
  hipRoof(g, 0, 8, W, roofH - 8, SHINGLE, 16, 12, "shingle");
  // dormer
  const dx = 40;
  g.shape(dx - 14, 18, dx + 14, 44, (x, y) => y >= 18 && y <= 44 && Math.abs(x - dx) <= 4 + (y - 18) * 0.62, (x) => (x < dx ? SHINGLE[1] : SHINGLE[3]));
  g.rect(dx - 9, 30, 19, 14, PLASTER[1]); g.frame(dx - 9, 30, 19, 15, OL); g.hl(dx - 8, dx + 8, 31, PLASTER[3]);
  litWindow(g, dx - 4, 34, 9, 7);
  g.hl(dx - 10, dx + 10, 45, SHINGLE[5]);
  // chimney with smoke
  const chx = W - 42;
  g.rect(chx, 10, 14, 24, "#c46a4e");
  for (let y = 12; y < 34; y += 4) g.hl(chx, chx + 13, y, "#9e4a42");
  for (let y = 10; y < 34; y += 4) for (let x = chx + ((y >> 2) % 2 ? 3 : 0); x < chx + 14; x += 6) g.px(x, y + 1, "#9e4a42");
  g.vl(chx + 1, 10, 33, "#e08a68"); g.rect(chx + 11, 10, 2, 24, "#8a3e40");
  g.frame(chx, 10, 14, 24, OL);
  g.rect(chx - 2, 8, 18, 4, GREY[1]); g.frame(chx - 2, 8, 18, 4, OL); g.hl(chx - 1, chx + 14, 9, GREY[0]);
  g.hl(chx + 1, chx + 12, 34, SHINGLE[5]);
  sphere(g, chx + 3, 4, 4, 3, ["#ffffff", "#ece6ee", "#c8c0d8", "#a89ec0"], Infinity, "#a89ec0");
  sphere(g, chx - 5, 2, 3, 2, ["#ffffff", "#ece6ee", "#c8c0d8", "#a89ec0"], Infinity, "#a89ec0");
  // facade: plaster with timber framing
  const fy = roofH;
  wallFace(g, 3, fy, W - 6, H - fy, PLASTER, STONE, 6);
  eaveShadow(g, 3, fy + 2, W - 6, PLASTER[2]);
  const beam = (x0: number, y0: number, x1: number, y1: number) => g.line(x0, y0, x1, y1, WOOD[2]);
  g.rect(3, fy + 3, W - 6, 3, WOOD[1]); g.hl(3, W - 4, fy + 3, WOOD[0]); g.hl(3, W - 4, fy + 5, WOOD[3]);
  g.rect(3, fy + 30, W - 6, 3, WOOD[1]); g.hl(3, W - 4, fy + 30, WOOD[0]); g.hl(3, W - 4, fy + 32, WOOD[3]);
  const posts = [3, 44, Math.round(cx) - 18, Math.round(cx) + 15, W - 47, W - 6];
  for (const p of posts) { g.rect(p, fy + 3, 3, H - fy - 9, WOOD[1]); g.vl(p, fy + 3, H - 7, WOOD[0]); g.vl(p + 2, fy + 3, H - 7, WOOD[3]); }
  // X braces in the lower panels near the corners
  for (const [a, c] of [[6, 43], [W - 44, W - 7]]) { beam(a, fy + 34, c, H - 8); beam(a, H - 8, c, fy + 34); beam(a + 1, fy + 34, c + 1, H - 8); beam(a + 1, H - 8, c + 1, fy + 34); }
  // windows
  for (const wx of [14, W - 34]) { litWindow(g, wx, fy + 11, 14, 12); flowerBox(g, wx - 2, fy + 24, 18); }
  for (const wx of [56]) { litWindow(g, wx, fy + 38, 12, 11); flowerBox(g, wx - 2, fy + 50, 16); }
  litWindow(g, Math.round(cx) - 6, fy + 11, 12, 10);
  // hanging sign with a heart
  const sx = Math.round(cx) + 18;
  g.hl(sx, sx + 10, fy + 36, OL); g.vl(sx, fy + 34, fy + 37, OL);
  g.rect(sx + 2, fy + 39, 10, 8, WOOD[0]); g.frame(sx + 2, fy + 39, 10, 8, OL); g.vl(sx + 4, fy + 37, fy + 38, OL); g.vl(sx + 9, fy + 37, fy + 38, OL);
  const hx = sx + 5, hy = fy + 41;
  g.hl(hx, hx + 1, hy, RED[1]); g.hl(hx + 3, hx + 4, hy, RED[1]); g.hl(hx, hx + 4, hy + 1, RED[1]); g.hl(hx + 1, hx + 3, hy + 2, RED[1]); g.px(hx + 2, hy + 3, RED[1]);
  // door
  doorway(g, cx, H - 1, 22, 26, { open: true, trim: [WOOD[0], WOOD[2]], wood: WOOD });
  // lantern beside the door
  const lx = Math.round(cx) - 19;
  g.rect(lx, H - 24, 4, 5, LIT[1]); g.frame(lx - 1, H - 25, 6, 7, OL); g.px(lx + 1, H - 23, LIT[0]);
};

// ── León houses ──────────────────────────────────────────────────────────────────────────────────────────────
interface HouseSpec {
  wall: Ramp; roofH: number; hip: number;
  door: { cx: number; w: number; h: number; arch?: boolean; wood?: Ramp };
  windows: { x: number; y: number; w: number; h: number; flowers?: boolean; arch?: boolean }[];
  extra?: (g: G, fy: number) => void;
}
const house = (s: HouseSpec): BuildingArt => (b, X, Y, W, H) => {
  const g = new G(b, X, Y, W, H);
  hipRoof(g, 0, 0, W, s.roofH, TERRA, s.hip, Math.round(s.roofH * 0.3));
  const fy = s.roofH;
  wallFace(g, 2, fy, W - 4, H - fy, s.wall, STONE, 3);
  eaveShadow(g, 2, fy + 2, W - 4, s.wall[3]);
  for (const w of s.windows) grilleWindow(g, w.x, fy + w.y, w.w, w.h, WHITE, w.flowers, w.arch);
  s.extra?.(g, fy);
  doorway(g, s.door.cx, H - 1, s.door.w, s.door.h, { arch: s.door.arch, trim: [WHITE[0], WHITE[2]], wood: s.door.wood ?? WOOD });
};

const potPlant = (g: G, x: number, y: number) => {
  g.rect(x, y, 5, 4, TERRA[2]); g.hl(x, x + 4, y, TERRA[0]); g.frame(x - 1, y - 1, 7, 6, OL);
  sphere(g, x + 2, y - 3, 3, 3, GREEN);
};
const bougainvillea = (g: G, x: number, y: number, w: number) => {
  // one draped cluster: union of blobs, dithered blossom colours, darker underside
  const blobs: [number, number, number][] = [];
  for (let i = 0; i < w; i += 4) blobs.push([x + i + 2, y + 1 + Math.round(2 * Math.sin(i * 0.9)) + (i > w - 8 ? 3 : 0), 3 + (i % 8 === 4 ? 1 : 0)]);
  const inside = (px: number, py: number) => blobs.some(([bx, by, r]) => (px - bx) ** 2 + (py - by) ** 2 <= r * r + 1);
  g.shape(x - 2, y - 4, x + w + 3, y + 12, inside, (px, py) => {
    const below = !inside(px, py + 2);
    const v = hash(px, py);
    if (below) return v < 0.5 ? "#c84a88" : GREEN[2];
    return v < 0.45 ? "#f06aa0" : v < 0.65 ? "#ffc0d8" : v < 0.85 ? "#e0508e" : GREEN[1];
  }, "#6a2a50");
};

const houseA = house({
  wall: ORANGE, roofH: 34, hip: 14,
  door: { cx: 48, w: 14, h: 22, arch: true },
  windows: [{ x: 13, y: 9, w: 15, h: 11, flowers: true }, { x: 68, y: 9, w: 15, h: 11, flowers: true }],
  extra: (g) => { potPlant(g, 32, 57); potPlant(g, 60, 57); },
});
const houseB = house({
  wall: BLUE, roofH: 38, hip: 18,
  door: { cx: 26, w: 14, h: 24, wood: WOOD },
  windows: [{ x: 50, y: 10, w: 11, h: 14 }, { x: 72, y: 10, w: 11, h: 14 }],
  extra: (g, fy) => {
    // a little iron balcony with flowers under the windows
    g.rect(46, fy + 27, 42, 2, GREY[2]); g.frame(45, fy + 26, 44, 4, OL);
    for (let x = 47; x < 88; x += 3) g.vl(x, fy + 22, fy + 26, OLD);
    g.hl(45, 88, fy + 22, OLD);
    for (let x = 47; x < 87; x += 4) { g.px(x, fy + 21, FLOWERS[0]); g.px(x + 1, fy + 21, GREEN[1]); }
    // wall lamp
    g.rect(37, fy + 10, 3, 4, LIT[1]); g.frame(36, fy + 9, 5, 6, OL);
  },
});
const houseC = house({
  wall: YELLOW, roofH: 40, hip: 16,
  door: { cx: 40, w: 14, h: 24, arch: true, wood: [TEAL[0], TEAL[1], TEAL[2], TEAL[3]] },
  windows: [{ x: 9, y: 10, w: 9, h: 16, arch: true }, { x: 62, y: 10, w: 9, h: 16, arch: true }],
  extra: (g, fy) => { bougainvillea(g, 3, fy - 2, 22); potPlant(g, 52, 75); potPlant(g, 23, 75); },
});
const houseD = house({
  wall: LILAC, roofH: 24, hip: 12,
  door: { cx: 58, w: 12, h: 18 },
  windows: [{ x: 14, y: 7, w: 20, h: 9, flowers: true }],
  extra: (g) => { potPlant(g, 68, 43); },
});

export const BUILDINGS_A: Partial<Record<BuildingId, BuildingArt>> = {
  cathedral, phburgers, cobblestone, academy, inn, houseA, houseB, houseC, houseD,
};
