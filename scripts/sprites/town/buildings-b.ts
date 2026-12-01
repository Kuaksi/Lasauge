/**
 * Town buildings, part B: Boss Gate, Arena, Raid Portal, Quest Board, Hall of Fame, Market.
 * Top-down 3/4 view, light from the top-left. Every function draws only inside its pixel rect (x, y, w, h);
 * the entrance sits at the bottom edge, centred on the building's door tiles.
 */
import { PixBuf, hex, type RGBA } from "../../../src/lib/sprites/pixbuf";
import type { BuildingId } from "../../../src/lib/town/layout";
import type { BuildingArt } from "./buildings";

type Col = string | RGBA | null;

const TAU = Math.PI * 2;
const frac = (v: number) => v - Math.floor(v);
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** deterministic hash noise in [0,1) */
const hash = (x: number, y: number, s = 0) => frac(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453);

/** A clipped drawing surface in local coordinates (0,0 = the building's top-left). */
function cv(b: PixBuf, X: number, Y: number, W: number, H: number) {
  const p = (x: number, y: number, col: Col) => {
    x = Math.round(x);
    y = Math.round(y);
    if (col === null || x < 0 || y < 0 || x >= W || y >= H) return;
    b.set(X + x, Y + y, col);
  };
  const r = (x: number, y: number, w: number, h: number, col: Col) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p(x + i, y + j, col);
  };
  const hl = (x0: number, x1: number, y: number, col: Col) => { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) p(x, y, col); };
  const vl = (x: number, y0: number, y1: number, col: Col) => { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) p(x, y, col); };
  const line = (x0: number, y0: number, x1: number, y1: number, col: Col) => {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      p(x0, y0, col);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  };
  /** filled ellipse; centre/radii may be fractional (pixel centres are integers) */
  const ell = (cx: number, cy: number, rx: number, ry: number, col: Col) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) p(x, y, col);
  };
  /** soft additive-looking glow: alpha falls off with distance */
  const glow = (cx: number, cy: number, rad: number, col: string, maxA: number, ry = rad) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rad); x <= Math.ceil(cx + rad); x++) {
        const d = Math.sqrt(((x - cx) / rad) ** 2 + ((y - cy) / ry) ** 2);
        if (d < 1) p(x, y, hex(col, Math.round(maxA * (1 - d) ** 1.6)));
      }
  };
  /** scanline polygon fill */
  const poly = (pts: [number, number][], col: Col) => {
    const ys = pts.map((q) => q[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, c) => a - c);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x++) p(x, y, col);
    }
  };
  const blit = (src: PixBuf, dx: number, dy: number, flip = false) => {
    for (let y = 0; y < src.height; y++)
      for (let x = 0; x < src.width; x++) {
        const q = src.get(flip ? src.width - 1 - x : x, y);
        if (q[3] > 0) p(dx + x, dy + y, q);
      }
  };
  /** draw a character template; '.' and ' ' are transparent */
  const tpl = (x: number, y: number, rows: string[], pal: Record<string, Col>, flip = false) => {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const ch = row[flip ? row.length - 1 - i : i];
        if (ch !== "." && ch !== " " && pal[ch] !== undefined) p(x + i, y + j, pal[ch]);
      }
    });
  };
  /** symmetric template: left half as given, right half mirrored with its own (darker) palette */
  const tplSym = (x: number, y: number, rows: string[], palL: Record<string, Col>, palR: Record<string, Col>) => {
    const hw = rows[0].length;
    tpl(x, y, rows, palL);
    tpl(x + hw, y, rows, palR, true);
  };
  return { W, H, p, r, hl, vl, line, ell, glow, poly, blit, tpl, tplSym };
}
type Cv = ReturnType<typeof cv>;

/** brick/block courses with mortar lines and a lit top edge on each block */
function bricks(c: Cv, x0: number, y0: number, w: number, h: number, base: Col, mortar: Col, hi: Col, bw = 8, bh = 5, shift = 0) {
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const row = Math.floor(j / bh), yy = j % bh;
      const xx = (i + shift + (row % 2 ? bw >> 1 : 0)) % bw;
      let col = base;
      if (yy === bh - 1 || xx === bw - 1) col = mortar;
      else if (yy === 0 && xx < bw - 2) col = hi;
      c.p(x0 + i, y0 + j, col);
    }
}

/** draw into a scratch buffer, outline it, then paste it */
function outlined(c: Cv, w: number, h: number, dx: number, dy: number, ol: string, draw: (s: Cv) => void) {
  const buf = new PixBuf(w + 2, h + 2);
  draw(cv(buf, 1, 1, w, h));
  buf.outline(ol);
  c.blit(buf, dx - 1, dy - 1);
}

// ───────────────────────────────── palettes ─────────────────────────────────
const STONE = { o: "#2a2438", s3: "#4a4660", s2: "#686680", s1: "#8e8ca2", s0: "#b8b2be", hl: "#ded4ca" };
const RED = { o: "#4a1022", d: "#8a1a2e", m: "#c42e3c", l: "#ec5a50", hl: "#ff9a7a" };
const GOLD = { o: "#5a300e", d: "#a8621a", m: "#e09a26", l: "#f8cc4a", hl: "#fff2b8" };
const STEEL = { d: "#6a7090", m: "#b4bad0", l: "#eef0f8" };
const FIRE = { core: "#fffbe0", y: "#ffd84a", o: "#ff8a26", r: "#d8401e" };
const WOOD = { o: "#3a2016", d: "#6a3a22", m: "#9a5e32", l: "#c88a48", hl: "#e8b468" };

function torch(c: Cv, x: number, y: number) {
  c.glow(x + 0.5, y - 1, 11, "#ffb040", 90);
  c.r(x, y + 1, 2, 4, WOOD.d);
  c.p(x, y + 1, WOOD.l);
  c.r(x - 1, y, 4, 1, STONE.o);
  c.r(x - 1, y - 3, 4, 3, FIRE.r);
  c.r(x, y - 4, 2, 4, FIRE.o);
  c.p(x, y - 5, FIRE.o);
  c.r(x, y - 3, 2, 2, FIRE.y);
  c.p(x, y - 2, FIRE.core);
}

/** small triangular pennant on a pole; pole foot at (x, y) */
function pennant(c: Cv, x: number, y: number, h: number, col: { d: string; m: string; l: string }, dir = 1) {
  c.vl(x, y - h, y, WOOD.o);
  c.p(x, y - h - 1, GOLD.l);
  const rows = [7, 6, 5, 3, 2];
  rows.forEach((len, j) => {
    for (let i = 1; i <= len; i++) c.p(x + dir * i, y - h + j, j === 0 ? col.l : j >= 3 ? col.d : col.m);
  });
}

// ───────────────────────────────── Boss Gate ─────────────────────────────────
const SWORDS = [
  "w........w",
  "lw......wl",
  ".lw....wl.",
  "..lw..wl..",
  "...lwwl...",
  "....ww....",
  "...wllw...",
  "gg.w..w.gg",
  ".gg....gg.",
  ".hg....gh.",
  "h........h",
];

function banner(c: Cv, x: number, y: number) {
  // gold pole
  c.hl(x - 2, x + 15, y, GOLD.d);
  c.hl(x - 2, x + 15, y - 1, GOLD.l);
  c.p(x - 3, y - 1, GOLD.hl); c.p(x - 3, y, GOLD.m);
  c.p(x + 16, y - 1, GOLD.m); c.p(x + 16, y, GOLD.d);
  // cloth: 14 wide, 24 tall + swallowtail
  for (let j = 1; j <= 26; j++)
    for (let i = 0; i < 14; i++) {
      if (j > 22 && Math.abs(i - 6.5) < (j - 22) * 1.7) continue; // V notch
      let col = i === 0 || i === 13 ? RED.o : i === 1 ? RED.l : i >= 11 ? RED.d : RED.m;
      if (j === 26 || (j > 22 && Math.abs(i - 6.5) < (j - 21) * 1.7)) col = RED.o;
      if (j === 3 || j === 20) col = i === 0 || i === 13 ? RED.o : GOLD.m;
      c.p(x + i, y + j, col);
    }
  c.tpl(x + 2, y + 6, SWORDS, { w: STEEL.l, l: STEEL.d, g: GOLD.l, h: GOLD.d });
}

const gate: BuildingArt = (b, X, Y, W, H) => {
  const c = cv(b, X, Y, W, H);
  const S = STONE;
  // central gatehouse (between the two towers)
  const gx0 = 30, gx1 = 97, gw = gx1 - gx0 + 1;
  c.r(gx0, 0, gw, 3, S.s1);
  c.hl(gx0, gx1, 0, S.s0);
  c.hl(gx0, gx1, 3, S.s3);
  c.r(gx0, 4, gw, 11, S.s2); // walkway
  for (const yy of [8, 12]) c.hl(gx0, gx1, yy, S.s3);
  for (let i = gx0 + 3; i < gx1; i += 9) { c.vl(i, 4, 7, S.s3); c.vl(i + 4, 9, 11, S.s3); }
  c.hl(gx0, gx1, 4, S.s3);
  // parapet + merlons
  c.r(gx0, 15, gw, 2, S.s0);
  c.r(gx0, 17, gw, 5, S.s1);
  c.hl(gx0, gx1, 15, S.hl);
  for (let mx = gx0 + 3; mx + 6 <= gx1; mx += 11) {
    c.r(mx - 1, 12, 8, 10, S.o);
    c.r(mx, 13, 6, 2, S.hl);
    c.r(mx, 15, 6, 6, S.s1);
    c.vl(mx, 15, 20, S.s0);
    c.vl(mx + 5, 15, 20, S.s2);
  }
  // gatehouse front wall
  bricks(c, gx0, 22, gw, 42, S.s1, S.s2, S.s0, 10, 5);
  c.hl(gx0, gx1, 22, S.o);
  c.hl(gx0, gx1, 23, S.s3);
  c.hl(gx0, gx1, 24, S.s2);

  // archway: opening x 48..79, spring y 42, radius 16
  const ax = 63.5, ay = 42, ar = 16;
  const inOpen = (x: number, y: number) => x >= 48 && x <= 79 && (y >= ay || (x - ax) ** 2 + (y - ay) ** 2 <= ar * ar);
  // voussoirs
  for (let y = 20; y < 64; y++)
    for (let x = 40; x <= 87; x++) {
      const d = Math.sqrt((x - ax) ** 2 + (Math.min(y, ay) - ay) ** 2);
      if (inOpen(x, y) || d > ar + 5) continue;
      const lit = x < ax;
      if (y >= ay) {
        if (x >= 44 && x <= 47) c.p(x, y, x === 44 ? S.o : x === 45 ? S.hl : S.s0);
        if (x >= 80 && x <= 83) c.p(x, y, x === 83 ? S.o : S.s2);
        continue;
      }
      const ang = Math.atan2(y - ay, x - ax);
      const seg = frac((ang + Math.PI) / (Math.PI / 7));
      let col: Col = d > ar + 4 ? S.o : seg < 0.12 ? S.s3 : lit ? (d > ar + 2 ? S.hl : S.s0) : d > ar + 2 ? S.s1 : S.s2;
      if (Math.abs(x - ax) < 3 && d > ar - 0.5) col = d > ar + 4 ? S.o : x < ax ? S.hl : S.s0; // keystone
      c.p(x, y, col);
    }
  // inside the tunnel
  for (let y = 26; y < 64; y++) for (let x = 48; x <= 79; x++) if (inOpen(x, y)) c.p(x, y, "#1a1626");
  c.poly([[48, 64], [80, 64], [70, 52], [58, 52]], "#2e2a3c"); // floor
  c.poly([[53, 64], [75, 64], [67, 52], [61, 52]], "#7a6c58"); // road
  c.poly([[56, 64], [72, 64], [66, 54], [62, 54]], "#9a8a6c");
  c.line(48, 63, 58, 52, "#3a3650");
  c.line(79, 63, 69, 52, "#24202e");
  // far opening: daylight and the road out into the world
  const fx = 63.5, fy = 45, fr = 6;
  for (let y = 38; y <= 52; y++)
    for (let x = 57; x <= 70; x++) {
      if (!(x >= 58 && x <= 69 && (y >= fy || (x - fx) ** 2 + (y - fy) ** 2 <= fr * fr))) continue;
      let col = y < 46 ? "#cfe6ee" : y < 48 ? "#a8d878" : "#7cb850";
      if (y >= 48 && Math.abs(x - fx) < 1 + (y - 48) * 0.8) col = "#d8c8a0";
      if (y < 42) col = "#f0f4e8";
      c.p(x, y, col);
    }
  c.glow(fx, 48, 9, "#e8f0c0", 50);
  // raised portcullis teeth
  for (let x = 50; x <= 78; x += 4) {
    const top = Math.ceil(ay - Math.sqrt(Math.max(0, ar * ar - (x - ax) ** 2)));
    c.vl(x, top, 31, "#3c3a4c");
    c.p(x, 32, "#5c5a70");
  }
  c.hl(48, 79, 29, "#2c2a3a");

  // towers
  for (const tx of [0, 94]) {
    const tw = 34;
    c.r(tx, 0, tw, 20, S.s1);
    c.r(tx + 4, 3, tw - 8, 10, S.s2);
    c.hl(tx + 4, tx + tw - 5, 3, S.s3);
    c.vl(tx + 4, 3, 12, S.s3);
    c.hl(tx + 1, tx + tw - 2, 1, S.s0);
    c.vl(tx + 1, 1, 12, S.s0);
    c.hl(tx + 8, tx + 25, 8, S.s3); // flagstone joints
    c.vl(tx + 16, 4, 12, S.s3);
    // front merlons
    for (const mx of [tx, tx + 13, tx + 27]) {
      c.r(mx, 10, 7, 10, S.o);
      c.r(mx + 1, 11, 5, 2, S.hl);
      c.r(mx + 1, 13, 5, 6, S.s1);
      c.vl(mx + 1, 13, 18, S.s0);
      c.vl(mx + 5, 13, 18, S.s2);
    }
    c.hl(tx, tx + tw - 1, 19, S.s0);
    // tower face
    bricks(c, tx, 20, tw, 44, S.s1, S.s2, S.s0, 9, 5, tx);
    c.hl(tx, tx + tw - 1, 20, S.o);
    c.hl(tx, tx + tw - 1, 21, S.s3);
    c.vl(tx + 1, 22, 63, S.s0);
    c.vl(tx + tw - 2, 22, 63, S.s2);
    c.vl(tx + tw - 3, 22, 63, S.s2);
    c.vl(tx, 0, 63, S.o);
    c.vl(tx + tw - 1, 0, 63, S.o);
    c.hl(tx, tx + tw - 1, 0, S.o);
    // base course
    c.r(tx + 1, 58, tw - 2, 6, S.s2);
    c.hl(tx + 1, tx + tw - 2, 58, S.s0);
    c.hl(tx + 1, tx + tw - 2, 63, S.s3);
    banner(c, tx + 10, 27);
  }
  // the left tower casts a shadow onto the gatehouse
  for (let y = 4; y < 58; y++) for (let x = 34; x < 34 + (y < 22 ? 4 : 3); x++) c.p(x, y, hex("#1a1030", 70));
  // gatehouse base course (around the arch)
  for (const [a0, a1] of [[34, 43], [84, 93]]) {
    c.r(a0, 58, a1 - a0 + 1, 6, S.s2);
    c.hl(a0, a1, 58, S.s0);
    c.hl(a0, a1, 63, S.s3);
  }
  torch(c, 38, 40);
  torch(c, 88, 40);
};

// ───────────────────────────────── Arena ─────────────────────────────────
const SAND = { o: "#4a2c22", d2: "#86583a", d1: "#ac7a4e", m: "#cc9c66", l: "#e6be86", hl: "#f8dcaa" };

const arena: BuildingArt = (b, X, Y, W, H) => {
  const c = cv(b, X, Y, W, H);
  const S = SAND;
  const cx = (W - 1) / 2, cy = 76, RX = 108, RY = 62, WH = 28;
  const tierOut = 0.94, tierIn = 0.6, NT = 5;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = (x - cx) / RX, dy = (y - cy) / RY, r = Math.hypot(dx, dy);
      if (r <= 1) {
        const ang = Math.atan2(dy, dx);
        if (r > 0.975) { c.p(x, y, S.o); continue; }
        if (r > tierOut) {
          // outer rim walkway with little merlons
          const s = frac((ang * 86) / 9);
          c.p(x, y, r > 0.962 ? (s < 0.5 ? S.hl : S.l) : S.m);
          continue;
        }
        if (r > tierIn) {
          const t = ((tierOut - r) / (tierOut - tierIn)) * NT, f = frac(t);
          const riser = 1 - (0.14 + 0.32 * Math.max(0, -dy));
          let col: Col = f < 0.2 ? S.hl : f > riser ? (f > 0.93 ? S.d2 : S.d1) : S.l;
          // radial aisles with steps
          const u = frac((ang / TAU) * 16 + 0.5) - 0.5;
          if (Math.abs(u * (TAU / 16) * r * 86) < 1.3) col = f > riser ? S.d2 : f < 0.5 ? S.m : S.d1;
          c.p(x, y, col);
          continue;
        }
        if (r > tierIn - 0.022) { c.p(x, y, S.hl); continue; }
        // sand floor (dropped a few px) inside the podium wall
        const sxr = RX * 0.565, syr = RY * 0.555, scy = cy + 6;
        const rs = Math.hypot((x - cx) / sxr, (y - scy) / syr);
        if (rs > 1) {
          // podium wall face (visible on the far side)
          const yy = y - Math.floor(cy - RY * (tierIn - 0.022) * Math.sqrt(Math.max(0, 1 - ((x - cx) / (RX * (tierIn - 0.022))) ** 2)));
          c.p(x, y, yy <= 1 ? S.o : (yy + Math.floor(x / 6)) % 4 === 0 ? S.o : yy % 3 === 0 ? "#5c3a2c" : S.d2);
          continue;
        }
        const shadow = Math.hypot((x - 5 - cx) / sxr, (y - 4 - scy) / syr) > 1;
        let col: Col = shadow ? "#c8965e" : "#eccb90";
        if (Math.abs(rs - 0.42) < 0.028 || rs < 0.07) col = shadow ? "#b8864e" : "#d4aa70";
        if (!shadow && hash(x, y) < 0.018) col = "#f8e2b0";
        if (!shadow && hash(x, y, 3) < 0.012) col = "#d4aa70";
        c.p(x, y, col);
        continue;
      }
      if (Math.abs(dx) < 1 && y > cy) {
        const ye = cy + RY * Math.sqrt(1 - dx * dx), yy = Math.floor(y - ye);
        if (yy < 0 || yy > WH) continue;
        const theta = Math.asin(clamp(dx, -1, 1)), s = theta * RX;
        const tones = [S.hl, S.l, S.m, S.d1, S.d2];
        const ti = Math.min(4, Math.max(0, Math.floor(((dx + 1) / 2) * 4.2 + 0.2)));
        const tone = tones[Math.max(1, ti)], lighter = tones[Math.max(0, ti - 1)], darker = tones[Math.min(4, ti + 1)];
        let col: Col = tone;
        const u1 = frac(s / 14) * 14, u2 = frac((s + 7) / 14) * 14;
        if (yy === WH || Math.abs(dx) > 0.993) col = S.o;
        else if (yy <= 2) col = lighter;
        else if (yy === 3) col = darker;
        else if (yy <= 11) {
          const open = yy >= 6 ? u1 >= 5 && u1 < 10 : yy === 5 ? u1 >= 6 && u1 < 9 : false;
          if (open) col = u1 < 6 ? "#6a3c30" : "#3e2228";
          else if (u1 >= 4 && u1 < 11 && yy === 5) col = lighter;
        } else if (yy === 12) col = lighter;
        else if (yy === 13) col = darker;
        else if (yy <= WH - 3) {
          const open = yy >= 18 ? u2 >= 3 && u2 < 11 : yy === 17 ? u2 >= 4 && u2 < 10 : yy === 16 ? u2 >= 5 && u2 < 9 : false;
          if (open) col = u2 < 4 || yy === 18 ? "#6a3c30" : "#3e2228";
        } else col = darker;
        c.p(x, y, col);
      }
    }

  // VIP canopy on the far side
  for (let y = 8; y <= 19; y++)
    for (let x = 94; x <= 129; x++) {
      const st = Math.floor((x - 94) / 4) % 2 === 0;
      let col: Col = st ? RED.m : "#f6ecd8";
      if (y === 8 || x === 94 || x === 129) col = RED.o;
      else if (y === 9) col = st ? RED.l : "#fffaf0";
      else if (y >= 17) col = (x - 94) % 4 < 2 ? (st ? RED.d : "#d8c8b0") : y === 19 ? RED.o : st ? RED.d : "#d8c8b0";
      if (y === 19 && (x - 94) % 4 >= 2) continue;
      c.p(x, y, col);
    }
  c.r(95, 20, 34, 2, hex("#3a1a20", 70));

  // flags on the rim
  const flagCols = [RED, { d: "#1e3a8a", m: "#3a6ad0", l: "#7aa8f0" }, { d: "#a8621a", m: "#f2b830", l: "#ffe27a" }];
  const angs = [-0.5, -0.32, -0.18, 0.18, 0.32, 0.5].map((a) => a * Math.PI - Math.PI / 2);
  angs.push(Math.PI * 0.98, Math.PI * 0.02 - 0.0);
  angs.forEach((a, i) => {
    const px = Math.round(cx + Math.cos(a) * RX * 0.955), py = Math.round(cy + Math.sin(a) * RY * 0.955);
    pennant(c, px, py, 11, flagCols[i % 3], Math.cos(a) < 0 ? -1 : 1);
  });

  // main entrance gatehouse at the bottom
  const gx0 = 88, gx1 = 135, gy = 134, fy = 146;
  c.r(gx0, gy, gx1 - gx0 + 1, fy - gy, S.l);
  c.r(gx0 + 3, gy + 3, gx1 - gx0 - 5, fy - gy - 6, S.m);
  c.hl(gx0 + 3, gx1 - 3, gy + 3, S.d1);
  for (const mx of [gx0, gx0 + 11, gx0 + 22, gx0 + 33, gx0 + 42]) {
    c.r(mx, fy - 5, 6, 5, S.o);
    c.r(mx + 1, fy - 4, 4, 2, S.hl);
    c.r(mx + 1, fy - 2, 4, 2, S.m);
  }
  c.hl(gx0, gx1, gy, S.o);
  c.vl(gx0, gy, H - 1, S.o);
  c.vl(gx1, gy, H - 1, S.o);
  bricks(c, gx0 + 1, fy, gx1 - gx0 - 1, H - fy, S.l, S.m, S.hl, 8, 5);
  c.vl(gx0 + 1, fy, H - 1, S.hl);
  c.vl(gx1 - 1, fy, H - 1, S.d1);
  c.vl(gx1 - 2, fy, H - 1, S.m);
  c.hl(gx0 + 1, gx1 - 1, fy, S.d2);
  // arch x 98..125, spring y 162, radius 14
  const ax = cx, ay = 162, ar = 14;
  const open = (x: number, y: number) => x >= 98 && x <= 125 && (y >= ay || (x - ax) ** 2 + (y - ay) ** 2 <= ar * ar);
  for (let y = fy + 1; y < H; y++)
    for (let x = gx0 + 2; x <= gx1 - 2; x++) {
      if (open(x, y)) continue;
      const d = Math.hypot(x - ax, Math.min(y, ay) - ay);
      if (y < ay && d <= ar + 4) {
        const seg = frac((Math.atan2(y - ay, x - ax) + Math.PI) / (Math.PI / 6));
        c.p(x, y, d > ar + 3 ? S.d2 : seg < 0.14 ? S.d1 : x < ax ? S.hl : S.l);
      } else if (y >= ay && (x === 96 || x === 97)) c.p(x, y, x === 96 ? S.d2 : S.hl);
      else if (y >= ay && (x === 126 || x === 127)) c.p(x, y, x === 127 ? S.d2 : S.d1);
    }
  for (let y = 0; y < H; y++) for (let x = 98; x <= 125; x++) if (open(x, y)) c.p(x, y, "#2c1a1e");
  c.poly([[98, H], [126, H], [118, 166], [106, 166]], "#4a3028");
  // glimpse of the sunny sand floor through the tunnel
  for (let y = 156; y <= 166; y++)
    for (let x = 105; x <= 118; x++)
      if (x >= 106 && x <= 117 && (y >= 161 || (x - ax) ** 2 + (y - 161) ** 2 <= 36)) c.p(x, y, y > 163 ? "#eccb90" : "#f8e2b0");
  c.glow(ax, 164, 10, "#ffe0a0", 60);
  c.poly([[101, H], [123, H], [117, 167], [107, 167]], "#7a5a44");
  // shield over the arch
  c.tpl(106, 136, [
    ".oooooooooo.",
    "oghhhhhhhhgo",
    "ogrrrlrrrrgo",
    "ogrlllllrrgo",
    "ogrrrlrrrdgo",
    ".ogrrlrrdgo.",
    "..ogrrrdgo..",
    "...oggggo...",
    "....oooo....",
  ], { o: S.o, g: GOLD.m, h: GOLD.hl, r: RED.m, l: STEEL.l, d: RED.d });
  torch(c, 92, 158);
  torch(c, 130, 158);
  pennant(c, gx0 + 2, gy - 1, 12, RED, -1);
  pennant(c, gx1 - 2, gy - 1, 12, RED, 1);
};

// ───────────────────────────────── Raid Portal ─────────────────────────────────
const DK = { o: "#140e1e", d3: "#211a32", d2: "#2f2644", d1: "#40365a", m: "#544870", l: "#6e6088", hl: "#8e7c9c" };
const PU = { core: "#fff8ff", c1: "#f6d2ff", c2: "#d98aff", c3: "#a84cf0", c4: "#6c26bc", c5: "#3a1270" };

function tier(c: Cv, x0: number, x1: number, topY: number, faceY: number, faceH: number) {
  const w = x1 - x0 + 1;
  c.r(x0, topY, w, faceY - topY, DK.m);
  for (let y = topY + 1; y < faceY - 2; y++)
    for (let x = x0 + 1; x < x1; x++) {
      const yy = (y - topY - 1) % 8, xx = (x + Math.floor((y - topY - 1) / 8) * 9) % 18;
      if (yy === 7 || xx === 17) c.p(x, y, DK.d1);
      else if (yy === 0 || xx === 0) c.p(x, y, DK.l);
    }
  c.hl(x0, x1, topY, DK.o);
  c.hl(x0 + 1, x1 - 1, topY + 1, DK.d1);
  c.hl(x0 + 1, x1 - 1, faceY - 1, DK.hl);
  c.hl(x0 + 1, x1 - 1, faceY - 2, DK.l);
  bricks(c, x0, faceY, w, faceH, DK.d2, DK.d3, DK.d1, 12, 6, x0);
  c.vl(x0 + 1, faceY, faceY + faceH - 1, DK.m);
  c.vl(x1 - 1, faceY, faceY + faceH - 1, DK.d3);
  c.vl(x0, topY, faceY + faceH - 1, DK.o);
  c.vl(x1, topY, faceY + faceH - 1, DK.o);
  c.hl(x0, x1, faceY + faceH - 1, DK.o);
  c.hl(x0 + 1, x1 - 1, faceY, DK.d3);
}

function crystal(c: Cv, x: number, base: number, h: number, w: number, lean = 0) {
  c.glow(x + w / 2, base - h / 2, Math.max(w, h * 0.6) + 4, PU.c3, 70);
  outlined(c, w + 6, h + 2, x - 3, base - h - 1, DK.o, (s) => {
    const mid = 3 + w / 2;
    for (let j = 0; j <= h; j++) {
      const yy = h - j; // from the bottom
      const tipT = clamp((h - yy) / Math.max(3, w * 0.8)); // narrowing at the tip
      const half = (w / 2) * Math.min(1, tipT * 1.2);
      const offs = lean * (j / h);
      for (let i = -Math.ceil(half); i <= Math.ceil(half); i++) {
        if (Math.abs(i) > half + 0.3) continue;
        const xx = mid + i + offs;
        const col = i < -half * 0.35 ? PU.c2 : i < 0.2 ? PU.c3 : i < half * 0.6 ? PU.c4 : PU.c5;
        s.p(xx, j + 1, col);
      }
      if (j > 1 && j < h - 2) s.p(mid - half * 0.45 + offs, j + 1, PU.c1);
    }
    s.p(mid + lean * (1 / h), 1, PU.core);
  });
}

function pillar(c: Cv, x: number, base: number, h: number, broken: number) {
  const w = 10;
  // body
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const y = base - j;
      const jag = j >= h - 3 && ((i * 7 + broken) % 5) < 2 + (j - (h - 3));
      if (jag) continue;
      c.p(x + i, y, i === 0 || i === w - 1 ? DK.o : i <= 2 ? DK.l : i <= 5 ? DK.m : i <= 7 ? DK.d1 : DK.d2);
    }
  // fluting
  for (let j = 3; j < h - 4; j++) { c.p(x + 3, base - j, DK.d1); c.p(x + 6, base - j, DK.d2); }
  // capital-less broken top seen from above
  c.hl(x + 1, x + w - 2, base - h + 3, DK.hl);
  // base block
  c.r(x - 2, base - 3, w + 4, 4, DK.m);
  c.hl(x - 2, x + w + 1, base - 3, DK.hl);
  c.hl(x - 2, x + w + 1, base, DK.o);
  c.vl(x - 2, base - 3, base, DK.o);
  c.vl(x + w + 1, base - 3, base, DK.o);
  // crack
  c.line(x + 2, base - h + 5, x + 5, base - h + 10, DK.o);
  c.line(x + 5, base - h + 10, x + 4, base - h + 14, DK.o);
  c.glow(x + w / 2, base - h + 2, 3, PU.c3, 0);
}

function brazier(c: Cv, x: number, y: number) {
  c.glow(x + 3, y - 3, 10, PU.c3, 110);
  c.r(x, y, 7, 3, DK.o);
  c.hl(x + 1, x + 5, y, DK.l);
  c.r(x + 2, y + 3, 3, 3, DK.o);
  c.r(x + 1, y - 3, 5, 3, PU.c4);
  c.r(x + 2, y - 5, 3, 4, PU.c3);
  c.p(x + 3, y - 6, PU.c2);
  c.r(x + 2, y - 3, 3, 2, PU.c2);
  c.p(x + 3, y - 2, PU.core);
}

const SKULL = [
  "oo...............",
  "oaoo.............",
  ".oabo............",
  ".oabbo...........",
  "..oabbo..........",
  "..oabbbo...oooooo",
  "...oabbboooaaaaaa",
  "....oabbbaaaaaaaa",
  ".....oabbaabbbbbb",
  "......oobabbbbbbb",
  "........obkkkkbbb",
  ".......obbkEEekbb",
  ".......obbkkEEkbb",
  "........obbkkkbbc",
  ".........obbbbbbc",
  "..........obbbbbc",
  "...........obkbbc",
  "...........obkbbc",
  "...........occccc",
  "...........otctct",
  "...........ot.t.t",
  "............o...o",
];

const raid: BuildingArt = (b, X, Y, W, H) => {
  const c = cv(b, X, Y, W, H);
  const cx = (W - 1) / 2;
  // corrupted ground in the corners
  // stepped ziggurat
  tier(c, 4, 219, 84, 144, 32);
  tier(c, 32, 191, 58, 106, 24);
  tier(c, 60, 163, 34, 70, 20);
  // stair up the top tier
  for (let y = 70; y <= 88; y++) {
    const st = (y - 70) % 3;
    c.hl(100, 123, y, st === 0 ? DK.l : st === 1 ? DK.m : DK.d2);
  }
  c.vl(99, 70, 88, DK.o); c.vl(124, 70, 88, DK.o);
  // shrine
  c.r(88, 30, 48, 18, DK.d1);
  c.hl(88, 135, 30, DK.o);
  c.hl(89, 134, 46, DK.l);
  c.hl(89, 134, 47, DK.m);
  bricks(c, 88, 48, 48, 14, DK.d2, DK.d3, DK.d1, 8, 5);
  c.vl(88, 30, 61, DK.o); c.vl(135, 30, 61, DK.o); c.hl(88, 135, 61, DK.o);
  c.vl(89, 48, 60, DK.m);
  // shrine doorway with glowing eyes
  c.r(104, 50, 16, 11, DK.o);
  c.ell(111.5, 50, 8, 4, DK.o);
  c.p(108, 54, PU.c2); c.p(115, 54, PU.c2);
  c.glow(108, 54, 3, PU.c3, 120); c.glow(115, 54, 3, PU.c3, 120);
  // runes on the faces
  const rune = ["ooo", "o.o", "ooo", ".o.", "o.o"];
  const rune2 = ["o.o", ".o.", "ooo", "o..", "ooo"];
  for (const [rx, ry, k] of [[20, 154, 0], [52, 154, 1], [166, 154, 0], [198, 154, 1], [44, 113, 1], [176, 113, 0], [70, 77, 0], [150, 77, 1]] as const) {
    c.glow(rx + 1, ry + 2, 5, PU.c3, 60);
    c.tpl(rx, ry, k ? rune2 : rune, { o: PU.c2 });
  }
  // cracks
  for (const [x0, y0, s] of [[30, 146, 1], [190, 150, -1], [140, 108, 1], [72, 72, -1]] as const) {
    c.glow(x0 + 2 * s, y0 + 7, 7, PU.c3, 50);
    c.line(x0, y0, x0 + 3 * s, y0 + 5, PU.c4);
    c.line(x0 + 3 * s, y0 + 5, x0 + 1 * s, y0 + 10, PU.c3);
    c.line(x0 + 1 * s, y0 + 10, x0 + 4 * s, y0 + 14, PU.c4);
    c.p(x0 + 3 * s, y0 + 5, PU.c2);
  }
  // braziers on the middle tier
  brazier(c, 40, 100);
  brazier(c, 177, 100);
  brazier(c, 66, 64);
  brazier(c, 151, 64);
  // broken pillars on the base tier
  pillar(c, 12, 132, 36, 1);
  pillar(c, 202, 132, 24, 3);
  // fallen drum
  c.r(186, 126, 10, 6, DK.m);
  c.ell(196, 129, 2, 3, DK.l);
  c.hl(186, 195, 126, DK.hl);
  c.hl(186, 195, 131, DK.o);
  // crystals
  crystal(c, 40, 140, 16, 6, -1);
  crystal(c, 48, 142, 10, 5, 1);
  crystal(c, 176, 141, 18, 6, 1);
  crystal(c, 169, 142, 9, 4, -1);
  crystal(c, 14, 170, 12, 5, -1);
  crystal(c, 202, 171, 14, 6, 1);
  // the great floating crystal above the shrine
  c.glow(111.5, 22, 22, PU.c3, 90);
  crystal(c, 106, 40, 36, 11, 0);
  c.ell(111.5, 44, 7, 1.5, hex(PU.c2, 160));

  // portal frame: thick arch + pillars
  const ax = cx, ay = 146, rin = 20, rout = 31.5;
  const inOpen = (x: number, y: number) => x >= 92 && x <= 131 && (y >= ay || (x - ax) ** 2 + (y - ay) ** 2 <= rin * rin);
  for (let y = 110; y < H; y++)
    for (let x = 78; x <= 145; x++) {
      if (inOpen(x, y)) continue;
      const d = Math.hypot(x - ax, Math.min(y, ay) - ay);
      if (y < ay) {
        if (d > rout) continue;
        const ang = Math.atan2(y - ay, x - ax);
        const seg = frac((ang + Math.PI) / (Math.PI / 6) + 0.5);
        let col: Col = d > rout - 1.2 ? DK.o : seg < 0.09 ? DK.o : x < ax - 4 ? (d > rout - 4 ? DK.hl : DK.l) : x < ax + 6 ? DK.m : DK.d1;
        if (d < rin + 1.5) col = PU.c4;
        c.p(x, y, col);
      } else {
        if (x < 80 || x > 143) continue;
        const left = x < ax;
        const i = left ? x - 80 : 143 - x; // 0 = outer edge
        let col: Col = i === 0 ? DK.o : left ? (i < 4 ? DK.l : i < 8 ? DK.m : DK.d1) : i < 4 ? DK.d2 : i < 8 ? DK.d1 : DK.m;
        if (i === 11) col = PU.c4;
        if ((y - ay) % 9 === 8) col = DK.o;
        c.p(x, y, col);
      }
    }
  // swirling vortex
  for (let y = 120; y < H; y++)
    for (let x = 92; x <= 131; x++) {
      if (!inOpen(x, y)) continue;
      const vx = (x - ax) / 20, vy = (y - 152) / 22;
      const rho = Math.hypot(vx, vy), th = Math.atan2(vy, vx);
      const v = frac(th / TAU * 2 + rho * 1.7);
      let col: Col;
      if (rho < 0.1) col = PU.core;
      else if (rho < 0.2) col = PU.c1;
      else {
        const lvl = Math.min(5, Math.floor(rho * 3.2 + (v < 0.5 ? 0 : 1.1)));
        col = [PU.c1, PU.c2, PU.c3, PU.c4, PU.c5, "#220a44"][lvl];
      }
      c.p(x, y, col);
    }
  // threshold glow + sparks
  c.hl(92, 131, H - 1, PU.c2);
  for (const [sx, sy] of [[86, 120], [137, 126], [96, 108], [127, 104], [74, 140], [150, 136]] as const) {
    c.p(sx, sy, PU.c1);
    c.p(sx - 1, sy, hex(PU.c2, 140)); c.p(sx + 1, sy, hex(PU.c2, 140));
    c.p(sx, sy - 1, hex(PU.c2, 140)); c.p(sx, sy + 1, hex(PU.c2, 140));
  }
  c.glow(ax, 152, 44, PU.c3, 70, 34);
  // dragon skull crowning the portal
  const bone = { o: DK.o, a: "#e6dcea", b: "#bcaecc", c: "#8a7aa0", k: "#1c1028", E: PU.c2, e: PU.core, t: "#f4eef6" };
  const boneR = { ...bone, a: "#bcaecc", b: "#9a8ab0", c: "#6e5e88", E: PU.c2, e: PU.c1 };
  c.glow(ax, 112, 6, PU.c3, 90, 3);
  c.tplSym(78, 96, SKULL, bone, boneR);
};

// ───────────────────────────────── Quest Board ─────────────────────────────────
const quest: BuildingArt = (b, X, Y, W, H) => {
  const c = cv(b, X, Y, W, H);
  const P = { p: "#f6eacc", s: "#dcc89c", d: "#b49a6c", t: "#7a6448" };
  // ground shadow
  c.r(4, 27, 40, 4, hex("#203018", 70));
  // posts
  for (const px of [3, 40]) {
    c.r(px, 3, 5, 29, WOOD.o);
    c.vl(px + 1, 4, 30, WOOD.l);
    c.vl(px + 2, 4, 30, WOOD.m);
    c.vl(px + 3, 4, 30, WOOD.d);
  }
  // little shingle roof
  c.r(0, 0, 48, 6, WOOD.o);
  c.r(1, 1, 46, 3, "#b84a34");
  c.hl(1, 46, 1, "#e07050");
  for (let x = 3; x < 46; x += 5) c.vl(x, 2, 3, "#8a2e26");
  c.hl(1, 46, 4, "#6a2620");
  // board
  c.r(5, 6, 38, 20, WOOD.o);
  c.r(6, 7, 36, 18, WOOD.m);
  c.hl(6, 41, 7, WOOD.hl);
  c.vl(6, 7, 24, WOOD.l);
  c.r(8, 9, 32, 14, "#7a4a2a");
  for (const y of [13, 18]) c.hl(8, 39, y, "#6a3c22");
  c.hl(6, 41, 24, WOOD.d);
  // pinned notes
  const note = (x: number, y: number, w: number, h: number, pin: string, gold = false) => {
    c.r(x + 1, y + 1, w, h, hex("#2a1408", 110));
    c.r(x, y, w, h, gold ? "#ffe6a0" : P.p);
    c.vl(x + w - 1, y + 1, y + h - 1, gold ? "#e8bc5a" : P.s);
    c.hl(x, x + w - 1, y + h - 1, gold ? "#e8bc5a" : P.s);
    if (!gold) for (let ly = y + 3; ly < y + h - 1; ly += 2) c.hl(x + 1, x + w - 3 - ((ly * 3) % 3), ly, gold ? "#a8621a" : P.t);
    c.p(x + (w >> 1), y, pin);
    c.p(x + (w >> 1) - 1, y, "#fff");
  };
  note(9, 9, 7, 9, "#e03a3a");
  note(17, 10, 8, 12, "#3a7ae0", true);
  note(27, 9, 6, 8, "#3ac060");
  note(34, 11, 6, 10, "#e03a3a");
  note(28, 18, 5, 5, "#f2c24a");
  // quest mark on the golden note
  c.r(20, 12, 2, 5, "#c8341e"); c.p(20, 12, "#f06a4a"); c.r(20, 18, 2, 2, "#c8341e");
  // feet
  c.r(2, 30, 7, 2, WOOD.o); c.r(39, 30, 7, 2, WOOD.o);
};

// ───────────────────────────────── Hall of Fame ─────────────────────────────────
const MARBLE = { o: "#3a3248", d: "#7a7290", m: "#a8a2ba", l: "#d2ccdc", hl: "#f2ece6" };
const LAUREL = [
  ".g...........g.",
  "gL...........Lg",
  "Ll...........lL",
  "lL....***....Ll",
  ".Ll..*****..lL.",
  ".lL...***...Ll.",
  "..lLl..*..lLl..",
  "....lLl.lLl....",
  "......lRl......",
];

const fame: BuildingArt = (b, X, Y, W, H) => {
  const c = cv(b, X, Y, W, H);
  const M = MARBLE;
  // shadow
  c.ell(24, 45, 23, 3, hex("#203018", 80));
  // bottom step
  c.r(1, 38, 46, 10, M.o);
  c.r(2, 39, 44, 3, M.l);
  c.hl(2, 45, 39, M.hl);
  c.r(2, 42, 44, 5, M.m);
  c.vl(2, 42, 46, M.l);
  c.vl(45, 42, 46, M.d);
  // middle step
  c.r(5, 31, 38, 8, M.o);
  c.r(6, 32, 36, 3, M.l);
  c.hl(6, 41, 32, M.hl);
  c.r(6, 35, 36, 3, M.m);
  c.vl(41, 35, 37, M.d);
  // red runner down the front steps
  c.r(18, 32, 12, 16, RED.m);
  c.vl(18, 32, 47, RED.l);
  c.vl(29, 32, 47, RED.d);
  for (const y of [34, 35, 41, 42]) c.hl(18, 29, y, y % 7 === 6 || y === 41 || y === 34 ? RED.d : RED.m);
  c.hl(18, 29, 47, RED.o);
  c.hl(19, 28, 32, GOLD.l);
  c.hl(19, 28, 39, GOLD.l);
  // plinth
  c.r(10, 17, 28, 15, M.o);
  c.r(11, 18, 26, 3, M.l);
  c.hl(11, 36, 18, M.hl);
  c.r(11, 21, 26, 10, M.m);
  c.vl(11, 21, 30, M.l);
  c.vl(36, 21, 30, M.d);
  c.vl(35, 21, 30, M.d);
  c.hl(11, 36, 21, M.d);
  c.tpl(16, 22, LAUREL, { g: "#2a6a3a", L: "#3e9448", l: "#78c45a", "*": GOLD.l, R: RED.m });
  // trophy cup
  outlined(c, 28, 19, 10, 0, GOLD.o, (s) => {
    const ccx = 13.5;
    // handles
    for (let y = 2; y <= 11; y++)
      for (let x = 0; x <= 27; x++) {
        const d = Math.hypot((Math.abs(x - ccx) - 11) / 3.2, (y - 6) / 4);
        if (d <= 1 && d >= 0.45 && Math.abs(x - ccx) > 9) s.p(x, y, x < ccx ? GOLD.l : GOLD.d);
      }
    // bowl
    for (let y = 2; y <= 13; y++) {
      const hw = 9.5 * Math.sqrt(Math.max(0, 1 - ((y - 2) / 12.5) ** 2));
      for (let x = Math.ceil(ccx - hw); x <= Math.floor(ccx + hw); x++) {
        const u = (x - ccx) / hw;
        s.p(x, y, u < -0.55 ? GOLD.l : u < -0.35 ? GOLD.hl : u < 0.25 ? GOLD.m : u < 0.7 ? GOLD.d : "#7a4412");
      }
    }
    // rim (seen from above) and dark inside
    s.ell(ccx, 2, 9.6, 2.3, GOLD.l);
    s.ell(ccx, 2, 7.6, 1.3, "#8a4e16");
    s.hl(8, 12, 0, GOLD.hl);
    // gem
    s.r(13, 7, 2, 2, RED.m); s.p(13, 7, RED.hl);
    // stem + knot + foot
    s.r(12, 14, 4, 2, GOLD.d); s.p(12, 14, GOLD.l);
    s.r(11, 15, 6, 1, GOLD.m); s.p(11, 15, GOLD.hl);
    s.r(12, 16, 4, 1, GOLD.d);
    s.r(9, 17, 10, 2, GOLD.m);
    s.hl(9, 13, 17, GOLD.l);
    s.hl(9, 18, 18, GOLD.d);
  });
  // sparkles
  for (const [sx, sy] of [[6, 4], [41, 9], [8, 14]] as const) {
    c.p(sx, sy, "#ffffff");
    c.p(sx - 1, sy, GOLD.hl); c.p(sx + 1, sy, GOLD.hl); c.p(sx, sy - 1, GOLD.hl); c.p(sx, sy + 1, GOLD.hl);
  }
};

// ───────────────────────────────── Market ─────────────────────────────────
const TILE_R = { o: "#4a1c18", d: "#8a3424", m: "#b8502e", l: "#d8724a", hl: "#f29c6a" };

function awning(c: Cv, x0: number, x1: number, y0: number, y1: number, col: { o: string; d: string; m: string; l: string }, white: { d: string; m: string; l: string }) {
  for (let y = y0; y <= y1 + 3; y++)
    for (let x = x0; x <= x1; x++) {
      const k = Math.floor((x - x0) / 6), stripe = k % 2 === 0;
      const t = (y - y0) / (y1 - y0);
      if (y > y1) {
        // scalloped hem
        const u = ((x - x0) % 6) - 2.5;
        if (y - y1 > 3 - Math.abs(u) * 0.0 - (Math.abs(u) > 2 ? 2 : Math.abs(u) > 1 ? 1 : 0)) continue;
        c.p(x, y, y - y1 === 3 - (Math.abs(u) > 2 ? 2 : Math.abs(u) > 1 ? 1 : 0) ? col.o : stripe ? col.d : white.d);
        continue;
      }
      const tone = t < 0.25 ? 0 : t < 0.8 ? 1 : 2;
      let cc: string = stripe ? [col.d, col.m, col.l][tone] : [white.d, white.m, white.l][tone];
      if (x === x0 || x === x1 || y === y0) cc = col.o;
      c.p(x, y, cc);
    }
  c.hl(x0 + 1, x1 - 1, y1, col.o);
}

function lantern(c: Cv, x: number, y: number) {
  c.glow(x + 1, y + 4, 10, "#ffb040", 100);
  c.vl(x + 1, y - 3, y, WOOD.o);
  c.r(x - 1, y + 1, 5, 7, "#5a2a1a");
  c.r(x, y + 2, 3, 5, "#ff9a3a");
  c.vl(x + 1, y + 3, y + 5, FIRE.y);
  c.p(x + 1, y + 4, FIRE.core);
  c.hl(x - 1, x + 3, y + 1, "#8a3a1a");
}

function crate(c: Cv, x: number, y: number, w: number, fruit: string[], kind: "round" | "loaf" = "round") {
  // front face
  c.r(x, y + 4, w, 9, WOOD.o);
  c.r(x + 1, y + 5, w - 2, 7, WOOD.m);
  c.hl(x + 1, x + w - 2, y + 5, WOOD.l);
  c.hl(x + 1, x + w - 2, y + 8, WOOD.d);
  c.vl(x + 1, y + 5, y + 11, WOOD.l);
  c.vl(x + w - 2, y + 5, y + 11, WOOD.d);
  // heap of goods on top
  c.r(x, y + 1, w, 4, WOOD.o);
  const [d, m, l] = fruit;
  for (let i = 0; i < Math.floor((w - 2) / 3); i++) {
    const fx = x + 1 + i * 3, fy = y + (i % 2 ? 1 : 0);
    if (kind === "loaf") {
      c.r(fx, fy + 1, 3, 3, m); c.p(fx, fy + 1, l); c.hl(fx, fx + 2, fy + 3, d);
    } else {
      c.r(fx, fy, 3, 3, m); c.p(fx, fy, l); c.p(fx + 2, fy + 2, d); c.p(fx + 1, fy + 2, d);
      c.p(fx + 1, fy - 1, "#3e8a3a");
    }
  }
}

const shop: BuildingArt = (b, X, Y, W, H) => {
  const c = cv(b, X, Y, W, H);
  const T = TILE_R;
  // roof (seen from above, sloping toward the street)
  c.r(0, 0, W, 34, T.o);
  for (let y = 1; y < 33; y++)
    for (let x = 1; x < W - 1; x++) {
      // barrel tiles: vertical runs of round tiles, overlapping courses every 6 rows
      const row = Math.floor((y - 4) / 6), yy = (y - 4) % 6;
      const xx = (x + (row % 2) * 3) % 6;
      let col: Col = xx === 0 ? T.d : xx === 1 ? T.l : xx === 2 ? T.hl : xx <= 4 ? T.m : "#a04028";
      if (yy === 5) col = xx === 0 || xx === 5 ? T.o : T.d; // shadow under the next course
      else if (yy === 0 && xx > 0) col = xx <= 2 ? T.hl : T.l;
      if (y < 4) col = y === 1 ? "#d0684a" : y === 2 ? T.m : T.o; // ridge cap
      if (x > W - 8 && col !== T.o) col = T.d;
      if (x < 4 && y >= 4 && col === T.m) col = T.l;
      c.p(x, y, col);
    }
  // chimney with a little smoke
  c.r(128, 0, 10, 10, STONE.o);
  c.r(129, 1, 8, 8, STONE.s1);
  c.hl(129, 136, 1, STONE.hl);
  c.r(130, 2, 6, 3, "#2a2430");
  c.hl(1, W - 2, 32, T.o);
  c.hl(1, W - 2, 33, "#2a1410");
  // front wall + posts
  c.r(0, 34, W, H - 34, "#5a3422");
  for (let x = 1; x < W - 1; x++) for (let y = 35; y < H; y++) if (x % 7 === 0) c.p(x, y, "#4a2a1a");
  c.r(4, 50, 54, 22, "#3a2018"); // stall interiors (shade)
  c.r(102, 50, 54, 22, "#3a2018");
  // shelves with goods at the back of the stalls
  for (const sx of [6, 104]) {
    c.hl(sx, sx + 49, 60, WOOD.l); c.hl(sx, sx + 49, 61, WOOD.d);
    for (let i = 0; i < 12; i++) {
      const gx = sx + 2 + i * 4, cols = ["#5ab0e0", "#e05a8a", "#7ad05a", "#f2c24a", "#b07ae0"];
      const g = cols[(i * 3 + sx) % 5];
      c.r(gx, 56, 2, 4, g); c.p(gx, 56, "#ffffff");
      c.p(gx, 55, "#c8a070");
    }
  }
  // posts
  for (const px of [0, 58, 96, 154]) {
    const pw = px === 0 || px === 154 ? 6 : 6;
    c.r(px, 34, pw, H - 34, WOOD.o);
    c.vl(px + 1, 35, H - 1, WOOD.hl);
    c.vl(px + 2, 35, H - 1, WOOD.l);
    c.vl(px + 3, 35, H - 1, WOOD.m);
    c.vl(px + 4, 35, H - 1, WOOD.d);
  }
  // centre entrance: open hall interior
  c.r(64, 40, 32, H - 40, "#4a2a1c");
  c.r(66, 44, 28, 20, "#5e3a24");
  for (let y = 64; y < H; y++)
    for (let x = 64; x < 96; x++) c.p(x, y, (y - 64) % 6 === 5 ? "#6a4228" : (x + (Math.floor((y - 64) / 6) % 2) * 5) % 10 === 0 ? "#7a4e30" : "#9a6a42");
  c.hl(64, 95, 64, "#3a2014");
  // back shelves inside
  c.hl(66, 93, 52, WOOD.l); c.hl(66, 93, 53, WOOD.d);
  for (let i = 0; i < 7; i++) {
    c.r(67 + i * 4, 48, 3, 4, ["#d8b060", "#7ad05a", "#e05a5a", "#5ab0e0"][i % 4]);
    c.p(67 + i * 4, 48, "#fff6d0");
  }
  c.hl(66, 93, 60, WOOD.l); c.hl(66, 93, 61, WOOD.d);
  for (let i = 0; i < 5; i++) { c.r(68 + i * 5, 57, 4, 3, "#a86a3a"); c.hl(68 + i * 5, 71 + i * 5, 57, "#d8a060"); }
  c.glow(80, 70, 18, "#ffc060", 60);
  // doormat
  c.r(70, H - 5, 20, 4, "#c84a3a");
  c.hl(70, 89, H - 5, "#e87a5a");
  for (let x = 71; x < 89; x += 3) c.vl(x, H - 4, H - 2, "#a8342a");
  // lintel + hanging sign over the entrance
  c.r(58, 34, 44, 6, WOOD.o);
  c.hl(59, 100, 35, WOOD.hl);
  c.r(59, 36, 42, 3, WOOD.m);
  c.vl(72, 40, 41, WOOD.o); c.vl(87, 40, 41, WOOD.o);
  c.r(70, 42, 20, 10, WOOD.o);
  c.r(71, 43, 18, 8, "#2e5a8a");
  c.hl(71, 88, 43, "#4a82b8");
  c.ell(80, 47, 3.2, 3.2, GOLD.d);
  c.ell(79.6, 46.6, 2.6, 2.6, GOLD.l);
  c.vl(80, 45, 48, GOLD.d);
  c.p(78, 45, GOLD.hl);
  // awnings over the side stalls
  awning(c, 2, 61, 33, 49, { o: RED.o, d: RED.d, m: RED.m, l: RED.l }, { d: "#d8ccc0", m: "#f2ece4", l: "#ffffff" });
  awning(c, 98, 157, 33, 49, { o: "#1a2a5a", d: "#2a4a9a", m: "#3a6ad0", l: "#6a9af0" }, { d: "#d0d4dc", m: "#eef0f4", l: "#ffffff" });
  // counters with crates of goods
  for (const [sx, goods] of [
    [4, [["#8a1a1a", "#d83a2a", "#ff8a6a"], ["#c0601a", "#f29a2a", "#ffd07a"], ["#4a2a6a", "#8a4ab0", "#c08ae0"]]],
    [102, [["#2a6a2a", "#5ab040", "#a8e070"], ["#8a5a1a", "#d8a050", "#f8d898"], ["#a8841a", "#f2d040", "#fff0a0"]]],
  ] as const) {
    c.r(sx, 72, 54, H - 72, WOOD.o);
    c.r(sx + 1, 73, 52, 3, WOOD.l);
    c.hl(sx + 1, sx + 52, 73, WOOD.hl);
    bricks(c, sx + 1, 76, 52, H - 77, WOOD.m, WOOD.d, WOOD.l, 13, 5);
    goods.forEach((g, i) => crate(c, sx + 2 + i * 17, 66, 16, [...g], sx > 50 && i === 1 ? "loaf" : "round"));
  }
  // barrels by the posts
  for (const bx of [50, 140]) {
    c.r(bx, 80, 8, 14, WOOD.o);
    c.r(bx + 1, 81, 6, 12, WOOD.m);
    c.vl(bx + 2, 81, 92, WOOD.l);
    c.vl(bx + 6, 81, 92, WOOD.d);
    c.hl(bx + 1, bx + 6, 84, STONE.s2); c.hl(bx + 1, bx + 6, 90, STONE.s2);
    c.ell(bx + 3.5, 81, 3, 1, WOOD.l);
  }
  // lanterns
  lantern(c, 30, 54);
  lantern(c, 127, 54);
  lantern(c, 66, 42);
  lantern(c, 92, 42);
};

export const BUILDINGS_B: Partial<Record<BuildingId, BuildingArt>> = { gate, arena, raid, quest, fame, shop };
