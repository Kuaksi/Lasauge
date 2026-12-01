/**
 * Town decorations (trees, lamps, fountain…). (x, y) = top-left in pixels; sizes from DECOR_SIZE.
 * Each piece is drawn into its own sprite buffer (so it gets a clean coloured outline), then pasted over a soft
 * drop shadow on the ground. Everything stays inside the decoration's tile footprint. Light from the top-left.
 */
import { PixBuf, type RGBA } from "../../../src/lib/sprites/pixbuf";
import { DECOR_SIZE, TILE, type DecorKind } from "../../../src/lib/town/layout";

type C = string | RGBA;
const SHADOW: RGBA = [46, 30, 84, 78];

const LEAF = { hi: "#a4d862", light: "#74c050", base: "#52a048", dark: "#387c48", deep: "#295f4a", out: "#203f38" };
const STONE = { hi: "#f6efe4", light: "#e4d8c8", base: "#cbbcae", dark: "#a496a0", deep: "#7e7290", out: "#4e4460" };
const WOOD = { hi: "#f0c084", light: "#dc9e62", base: "#bc7c48", dark: "#8c5636", deep: "#673c30", out: "#422826" };
const IRON = { hi: "#9690b8", base: "#585274", dark: "#3a3552", out: "#231f33" };
const WATER = { deep: "#3468b4", base: "#4a92d8", light: "#86c6f2", hi: "#e0f6ff" };

function hash(x: number, y: number, s = 0) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Fill an ellipse; `col` gets the normalised offset (nx, ny ∈ −1..1) and e = nx²+ny², returns a colour or null. */
function fillE(b: PixBuf, cx: number, cy: number, rx: number, ry: number, col: (nx: number, ny: number, e: number, x: number, y: number) => C | null) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, e = nx * nx + ny * ny;
      if (e > 1) continue;
      const c = col(nx, ny, e, x, y);
      if (c !== null) b.set(x, y, c);
    }
}
const inE = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => {
  const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
  return nx * nx + ny * ny <= 1;
};
/** Soft drop shadow: a translucent ellipse with a slightly darker core. */
function shadow(b: PixBuf, cx: number, cy: number, rx: number, ry: number) {
  fillE(b, cx, cy, rx, ry, (_nx, _ny, e) => (e < 0.55 ? [SHADOW[0], SHADOW[1], SHADOW[2], SHADOW[3] + 18] : SHADOW));
}
function sprite(kind: DecorKind) {
  const z = DECOR_SIZE[kind];
  return new PixBuf(z.w * TILE, z.h * TILE);
}
function place(b: PixBuf, s: PixBuf, x: number, y: number, outline: C) {
  s.outline(outline);
  b.blit(s, x, y);
}

/** A round leafy lobe, lit from the top-left, with a little leaf texture. */
function lobe(s: PixBuf, cx: number, cy: number, r: number, seed: number, pal = LEAF) {
  fillE(s, cx, cy, r, r * 0.92, (nx, ny, e, x, y) => {
    const l = nx * 0.8 + ny;
    let c: string = l < -0.95 ? pal.hi : l < -0.3 ? pal.light : l < 0.5 ? pal.base : l < 0.95 ? pal.dark : pal.deep;
    if (e > 0.82 && l > 0.2) c = pal.deep;
    const h = hash(x, y, seed);
    if (h < 0.07 && c === pal.base) c = pal.light;
    else if (h > 0.94 && c === pal.light) c = pal.base;
    else if (h > 0.9 && c === pal.base) c = pal.dark;
    return c;
  });
}

function tree(b: PixBuf, x: number, y: number) {
  shadow(b, x + 18, y + 27, 13, 4.5);
  const s = sprite("tree");
  // trunk with flared roots
  for (let ty = 19; ty <= 28; ty++) {
    const flare = ty >= 26 ? ty - 25 : 0;
    for (let tx = 13 - flare; tx <= 18 + flare; tx++) {
      const c = tx <= 13 ? WOOD.light : tx >= 17 ? WOOD.deep : WOOD.dark;
      s.set(tx, ty, ty === 28 ? WOOD.deep : c);
    }
  }
  s.set(15, 23, WOOD.deep); s.set(15, 24, WOOD.deep); s.set(16, 26, WOOD.deep);
  lobe(s, 16, 9.5, 9, 1);
  lobe(s, 8.5, 14.5, 7, 2);
  lobe(s, 23.5, 14.5, 7, 3);
  lobe(s, 16, 17, 8.5, 4);
  place(b, s, x, y, LEAF.out);
}

function pine(b: PixBuf, x: number, y: number) {
  shadow(b, x + 18, y + 43, 12, 4);
  const s = sprite("pine");
  for (let ty = 38; ty <= 44; ty++) for (let tx = 14; tx <= 17; tx++) s.set(tx, ty, tx === 14 ? WOOD.light : tx === 17 ? WOOD.deep : WOOD.dark);
  const P = { hi: "#86c672", light: "#56a462", base: "#3e8a58", dark: "#2c6c52", deep: "#204e48" };
  const tiers = [
    { t: 22, b: 40, hw: 14 },
    { t: 13, b: 32, hw: 12 },
    { t: 6, b: 23, hw: 9.5 },
    { t: 1, b: 14, hw: 6 },
  ];
  const cx = 15.5;
  for (const tr of tiers) {
    for (let ty = tr.t; ty <= tr.b; ty++) {
      const f = (ty - tr.t + 1) / (tr.b - tr.t + 1);
      const hw = Math.max(1, tr.hw * Math.pow(f, 0.85));
      for (let tx = Math.floor(cx - hw); tx <= Math.ceil(cx + hw); tx++) {
        const dx = tx + 0.5 - cx;
        if (Math.abs(dx) > hw) continue;
        // scalloped bottom edge
        const jag = (((tx + 64) % 5) + 5) % 5;
        if (ty === tr.b && (jag === 0 || jag === 4)) continue;
        if (ty === tr.b - 1 && jag === 0 && Math.abs(dx) > hw - 3) continue;
        const rel = dx / hw;
        let c = rel < -0.55 ? P.light : rel < 0.15 ? P.base : rel < 0.7 ? P.dark : P.deep;
        if (rel < -0.3 && ty - tr.t < (tr.b - tr.t) * 0.5) c = P.hi;
        if (ty === tr.b) c = rel < -0.4 ? P.dark : P.deep;
        else if (ty === tr.b - 1) c = rel < -0.4 ? P.base : P.dark;
        if (hash(tx, ty, 7) < 0.06 && c === P.base) c = P.light;
        s.set(tx, ty, c);
      }
    }
  }
  place(b, s, x, y, "#173a38");
}

function palm(b: PixBuf, x: number, y: number) {
  shadow(b, x + 17, y + 44, 10, 3.2);
  fillE(b, x + 19, y + 40, 12, 3.5, () => [SHADOW[0], SHADOW[1], SHADOW[2], 34]);
  const s = sprite("palm");
  const T = { light: "#deaa6c", base: "#b88050", dark: "#8a5a3a", band: "#6c4636" };
  // curved trunk from the base up to the crown
  for (let ty = 45; ty >= 15; ty--) {
    const t = (45 - ty) / 30;
    const cxT = 14 + 5 * t * t;
    const w = 4.4 - 1.4 * t;
    for (let tx = Math.floor(cxT - w / 2); tx <= Math.ceil(cxT + w / 2); tx++) {
      const d = (tx + 0.5 - cxT) / (w / 2);
      if (Math.abs(d) > 1.05) continue;
      let c = d < -0.4 ? T.light : d < 0.45 ? T.base : T.dark;
      if ((ty + 1) % 4 === 0) c = d < -0.4 ? T.base : T.band;
      s.set(tx, ty, c);
    }
  }
  const F = { light: "#8ad062", base: "#5cae4c", dark: "#3c8444", deep: "#2c6444" };
  const crown = { x: 19, y: 14 };
  const frond = (tipX: number, tipY: number, lift: number, back: boolean) => {
    const mx = (crown.x + tipX) / 2, my = (crown.y + tipY) / 2 - lift;
    let prev: [number, number] | null = null;
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const px = (1 - t) * (1 - t) * crown.x + 2 * (1 - t) * t * mx + t * t * tipX;
      const py = (1 - t) * (1 - t) * crown.y + 2 * (1 - t) * t * my + t * t * tipY;
      const w = t < 0.85 ? 1.6 : 0.8;
      const top = back ? F.base : F.light, mid = back ? F.dark : F.base, bot = back ? F.deep : F.dark;
      s.set(px, py - 1, w > 1 ? top : mid);
      s.set(px, py, mid);
      if (w > 1) s.set(px, py + 1, bot);
      // drooping leaflets along the underside
      if (i % 4 === 2 && t > 0.15 && t < 0.92 && prev) {
        const len = t < 0.6 ? 3 : 2;
        for (let k = 1; k <= len; k++) s.set(px - (px - prev[0]) * 0.5 * k, py + 1 + k, bot);
      }
      prev = [px, py];
    }
  };
  // back fronds first (darker), then the front ones
  frond(6, 4, 4, true);
  frond(28, 4, 4, true);
  frond(18, 1, 2, true);
  frond(2, 18, 6, false);
  frond(30, 19, 6, false);
  frond(9, 25, 3, false);
  frond(27, 26, 3, false);
  // coconuts
  for (const [cx, cy] of [[17, 16], [20, 17], [22, 15]] as const) {
    fillE(s, cx, cy, 1.8, 1.8, (nx, ny) => (nx + ny < -0.6 ? "#a87448" : nx + ny > 0.6 ? "#4e3028" : "#74482e"));
  }
  place(b, s, x, y, "#2a3a30");
}

function bush(b: PixBuf, x: number, y: number) {
  shadow(b, x + 9, y + 12.5, 7, 2.6);
  const s = sprite("bush");
  lobe(s, 5, 9, 4, 11);
  lobe(s, 11, 9, 4, 12);
  lobe(s, 8, 6.5, 4.6, 13);
  // a few berries / blossoms
  for (const [bx, by] of [[5, 7], [10, 6], [8, 10], [12, 10]] as const) { s.set(bx, by, "#f06a7a"); s.set(bx - 1, by - 1, "#ffd0d4"); }
  place(b, s, x, y, LEAF.out);
}

function fountain(b: PixBuf, x: number, y: number) {
  shadow(b, x + 51, y + 38, 44, 22);
  const s = sprite("fountain");
  const cx = 48;
  // outer basin: front face, rim top, water
  fillE(s, cx, 34, 44, 22, (nx, ny, _e, px) => {
    if (ny < 0) return null;
    const block = (px - 4) % 9 === 0;
    let c = nx < -0.55 ? STONE.light : nx < 0.35 ? STONE.base : nx < 0.8 ? STONE.dark : STONE.deep;
    if (block) c = STONE.deep;
    return c;
  });
  // band at the face's base
  fillE(s, cx, 34, 44, 22, (_nx, ny, e) => (ny > 0.55 && e > 0.88 ? STONE.deep : null));
  fillE(s, cx, 29, 44, 22, (nx, ny, e) => {
    const l = nx * 0.7 + ny;
    if (e > 0.93) return l < 0 ? STONE.hi : STONE.dark;
    return l < -0.4 ? STONE.hi : l < 0.5 ? STONE.light : STONE.base;
  });
  // water with the far rim's inner face and its shadow
  fillE(s, cx, 30, 37, 16.5, (_nx, _ny, _e, px, py) => {
    if (!inE(px, py - 3, cx, 30, 37, 16.5)) return (px % 9 === 4 ? STONE.deep : STONE.dark);
    if (!inE(px, py - 6, cx, 30, 37, 16.5)) return WATER.deep;
    return WATER.base;
  });
  // ripple rings around the centre column
  for (const [rx, ry] of [[14, 6], [22, 9.5], [30, 13]] as const) {
    for (let a = 0; a < 360; a += 2) {
      const r = (a * Math.PI) / 180;
      const px = cx + Math.cos(r) * rx, py = 31 + Math.sin(r) * ry;
      if (Math.sin(r * 3 + rx) > 0.2 && inE(Math.round(px), Math.round(py) - 6, cx, 30, 37, 16.5)) s.set(px, py, WATER.light);
    }
  }
  // centre column
  for (let py = 17; py <= 33; py++)
    for (let px = 44; px <= 51; px++) s.set(px, py, px <= 45 ? STONE.hi : px >= 50 ? STONE.dark : py % 6 === 0 ? STONE.base : STONE.light);
  s.hline(43, 52, 33, STONE.dark); s.hline(43, 52, 32, STONE.base);
  fillE(s, cx, 34, 6, 2, () => WATER.light); // splash ring where the column meets the water
  s.hline(44, 51, 33, STONE.dark);
  // upper bowl
  fillE(s, cx, 19, 15, 5.5, (nx, ny) => (ny < 0 ? null : nx < -0.5 ? STONE.light : nx < 0.4 ? STONE.base : STONE.dark));
  fillE(s, cx, 16, 15, 5.5, (nx, ny, e) => (e > 0.85 ? (nx + ny < 0 ? STONE.hi : STONE.dark) : STONE.light));
  fillE(s, cx, 16.3, 11.5, 3.8, (_nx, _ny, _e, px, py) => (!inE(px, py - 2, cx, 16.3, 11.5, 3.8) ? STONE.dark : WATER.base));
  // finial and spout
  s.rect(46, 8, 4, 8, STONE.light); s.vline(46, 8, 15, STONE.hi); s.vline(49, 8, 15, STONE.dark);
  fillE(s, cx, 8, 3, 2.2, (nx, ny) => (nx + ny < -0.3 ? STONE.hi : STONE.base));
  // water jet: rising spray and arcs falling into the bowl, sheets falling from the bowl into the basin
  s.vline(47, 1, 6, WATER.hi); s.vline(48, 2, 6, WATER.light);
  for (const dir of [-1, 1]) {
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const px = cx - 0.5 + dir * (1 + 9 * t), py = 3 - 3 * Math.sin(t * Math.PI * 0.8) + 10 * t * t;
      s.set(px, py, i % 3 === 2 ? WATER.light : WATER.hi);
    }
    for (let i = 0; i <= 9; i++) {
      const px = cx - 0.5 + dir * (14.5 + i * 0.35), py = 19 + i;
      s.set(px, py, i % 2 ? WATER.light : WATER.hi);
      s.set(px - dir, py, WATER.base);
    }
    s.set(cx - 0.5 + dir * 18, 29, WATER.hi); s.set(cx - 0.5 + dir * 16, 30, WATER.hi); s.set(cx - 0.5 + dir * 19, 28, WATER.light);
  }
  for (const [dx, dy] of [[-3, 2], [3, 2], [-6, 5], [6, 5], [0, 0]] as const) s.set(cx - 0.5 + dx, 1 + dy, WATER.hi);
  place(b, s, x, y, STONE.out);
}

function lamp(b: PixBuf, x: number, y: number) {
  shadow(b, x + 10, y + 29, 5, 2);
  // warm glow around the lantern
  fillE(b, x + 8, y + 8, 7.5, 7.5, (_nx, _ny, e) => [255, 214, 120, Math.round(70 * (1 - e))]);
  const s = sprite("lamp");
  // plinth
  s.rect(5, 26, 6, 4, IRON.base); s.hline(5, 10, 26, IRON.hi); s.vline(10, 26, 29, IRON.dark); s.hline(5, 10, 29, IRON.dark);
  s.rect(6, 24, 4, 2, IRON.base); s.set(6, 24, IRON.hi);
  // post with a decorative collar
  for (let py = 11; py <= 23; py++) { s.set(7, py, IRON.hi); s.set(8, py, IRON.dark); }
  s.hline(6, 9, 17, IRON.base); s.set(6, 17, IRON.hi); s.set(9, 17, IRON.dark);
  s.hline(6, 9, 11, IRON.base);
  // lantern: roof, glowing glass with frame bars, bottom cap
  s.hline(7, 8, 1, IRON.base);
  s.hline(6, 9, 2, IRON.base); s.set(6, 2, IRON.hi);
  s.hline(4, 11, 3, IRON.base); s.hline(4, 6, 3, IRON.hi); s.set(11, 3, IRON.dark);
  for (let py = 4; py <= 9; py++)
    for (let px = 5; px <= 10; px++) {
      let c = py <= 5 ? "#fff6c8" : px <= 6 ? "#ffe890" : px >= 9 ? "#f0b048" : "#ffd25e";
      if (px === 5 || px === 10) c = IRON.dark;
      if (px === 7 || px === 8) c = py === 4 ? "#fff6c8" : c;
      s.set(px, py, c);
    }
  s.vline(5, 4, 9, IRON.base); s.vline(10, 4, 9, IRON.dark);
  s.set(7, 6, "#ffffff"); s.set(7, 7, "#fff6c8");
  s.hline(5, 10, 10, IRON.base); s.set(10, 10, IRON.dark);
  place(b, s, x, y, IRON.out);
}

function bench(b: PixBuf, x: number, y: number) {
  for (let px = 4; px <= 30; px++) for (let d = 0; d < 3; d++) b.set(x + px, y + 12 + d, [SHADOW[0], SHADOW[1], SHADOW[2], SHADOW[3] - d * 14]);
  const s = sprite("bench");
  // iron end frames
  for (const fx of [2, 28]) { s.vline(fx, 2, 13, IRON.base); s.vline(fx + 1, 2, 13, IRON.dark); s.set(fx, 2, IRON.hi); s.hline(fx, fx + 1, 8, IRON.dark); }
  // backrest slats
  for (const sy of [2, 5]) {
    s.hline(4, 27, sy, WOOD.light); s.hline(4, 27, sy + 1, WOOD.dark);
    s.set(4, sy, WOOD.hi);
  }
  // seat planks (seen from above) and front edge
  s.hline(4, 27, 8, WOOD.hi); s.hline(4, 27, 9, WOOD.light); s.hline(4, 27, 10, WOOD.base); s.hline(4, 27, 11, WOOD.dark);
  for (const px of [10, 17, 23]) s.set(px, 9, WOOD.base);
  // legs
  for (const lx of [5, 25]) { s.vline(lx, 12, 13, IRON.base); s.vline(lx + 1, 12, 13, IRON.dark); }
  place(b, s, x, y, WOOD.out);
}

function flowers(b: PixBuf, x: number, y: number) {
  shadow(b, x + 9, y + 12, 6.5, 2.4);
  const s = sprite("flowers");
  const G = { light: "#6ab84c", base: "#4a984a", dark: "#357648" };
  fillE(s, 8, 9, 6.5, 4.6, (nx, ny) => (nx + ny < -0.7 ? G.light : nx + ny > 0.6 ? G.dark : G.base));
  // leaves poking out
  for (const [lx, ly] of [[2, 7], [13, 8], [4, 12], [11, 12]] as const) s.set(lx, ly, G.light);
  const blooms: [number, number, string, string][] = [
    [5, 6, "#ff7a8a", "#ffd0d6"], [10, 5, "#ffd45a", "#fff2c0"], [8, 9, "#f49ad0", "#ffe0f2"],
    [4, 10, "#b88ae8", "#e8d8ff"], [12, 9, "#ff7a8a", "#ffd0d6"], [7, 4, "#fff6ee", "#ffffff"],
  ];
  for (const [fx, fy, c, hi] of blooms) {
    s.set(fx, fy, c); s.set(fx + 1, fy, c); s.set(fx, fy + 1, c); s.set(fx + 1, fy + 1, "#c0506a");
    s.set(fx, fy, hi);
  }
  s.set(8, 5, "#ffd45a");
  place(b, s, x, y, "#2a4a38");
}

function well(b: PixBuf, x: number, y: number) {
  shadow(b, x + 18, y + 26, 13, 5);
  const s = sprite("well");
  const cx = 16;
  // stone ring: face then top, then the dark hole
  fillE(s, cx, 23, 12, 6, (nx, ny, _e, px, py) => {
    if (ny < 0) return null;
    if ((px + (py > 25 ? 3 : 0)) % 6 === 0 || py === 25) return STONE.deep;
    return nx < -0.5 ? STONE.light : nx < 0.4 ? STONE.base : STONE.dark;
  });
  fillE(s, cx, 20, 12, 6, (nx, ny, e) => (e > 0.5 ? (nx + ny < -0.2 ? STONE.hi : nx + ny > 0.6 ? STONE.dark : STONE.light) : null));
  fillE(s, cx, 20.3, 8.2, 3.6, (_nx, ny) => (ny < -0.2 ? "#2e2c4a" : "#2a4a86"));
  s.hline(13, 15, 21, "#6aa6e0"); s.set(18, 22, "#4a7ac0");
  // wooden posts
  for (const px of [5, 25]) {
    for (let py = 6; py <= 21; py++) { s.set(px, py, WOOD.light); s.set(px + 1, py, WOOD.dark); }
  }
  // winch bar with rope and bucket
  s.hline(5, 26, 10, WOOD.base); s.hline(5, 26, 11, WOOD.deep); s.set(27, 10, WOOD.dark); s.set(27, 11, WOOD.dark);
  s.vline(16, 12, 14, "#d8c39a");
  s.rect(14, 15, 5, 4, "#9e9ab4"); s.vline(14, 15, 18, "#cac6dc"); s.vline(18, 15, 18, "#6e6a88"); s.hline(14, 18, 16, "#5a5674");
  // little clay-tile roof
  const R = { hi: "#f08a62", light: "#dc6a4c", base: "#c0503e", dark: "#8e3a3a" };
  for (let py = 1; py <= 8; py++) {
    const inset = Math.max(0, 4 - py);
    for (let px = 2 + inset; px <= 29 - inset; px++) {
      let c = py === 1 ? R.hi : py >= 7 ? R.dark : (px + (py % 2) * 2) % 4 === 0 ? R.base : R.light;
      if (py === 8) c = (px % 4 === 1) ? R.base : R.dark;
      s.set(px, py, c);
    }
  }
  s.hline(5, 26, 1, R.hi);
  place(b, s, x, y, "#4a3040");
}

function statue(b: PixBuf, x: number, y: number) {
  shadow(b, x + 19, y + 28, 12, 3.5);
  const s = sprite("statue");
  const M = { hi: "#fbf7fb", light: "#e2dcea", base: "#c2bad2", dark: "#968cb0", deep: "#746a92" };
  // plinth: top face, front face with a brass plaque, base step
  s.rect(7, 19, 18, 3, M.light); s.hline(7, 24, 19, M.hi);
  for (let py = 22; py <= 27; py++) for (let px = 8; px <= 23; px++) s.set(px, py, px <= 9 ? M.light : px >= 22 ? M.dark : M.base);
  s.rect(12, 23, 8, 3, "#d8a840"); s.hline(12, 19, 23, "#f4d070"); s.hline(12, 19, 25, "#a87a30");
  s.rect(6, 28, 20, 2, M.dark); s.hline(6, 25, 28, M.base);
  // hero: cape, feet, legs, tunic, big chibi head with a fringe, raised sword
  for (let py = 10; py <= 17; py++) {
    const w = 1 + Math.floor((py - 10) / 3);
    for (let px = 12 - w; px <= 12; px++) s.set(px, py, px === 12 - w ? M.deep : M.dark);
  }
  s.rect(12, 17, 3, 2, M.dark); s.hline(12, 14, 17, M.base); s.rect(17, 17, 3, 2, M.deep); s.hline(17, 19, 17, M.dark);
  s.rect(13, 15, 2, 2, M.light); s.rect(17, 15, 2, 2, M.dark); s.set(15, 15, M.deep); s.set(16, 15, M.deep);
  for (let py = 10; py <= 14; py++) {
    const hw = py < 12 ? 3 : 3 + (py - 11) * 0.5;
    for (let px = Math.round(16 - hw); px <= Math.round(15 + hw); px++) s.set(px, py, px < 15 ? M.light : px > 17 ? M.dark : M.base);
  }
  s.hline(13, 18, 13, M.deep); s.set(15, 13, "#d8a840"); // belt + buckle
  s.set(12, 11, M.light); s.set(11, 12, M.base); s.set(11, 13, M.light); // left arm on the hip
  fillE(s, 16, 5.5, 5.2, 4.8, (nx, ny) => (nx + ny < -0.6 ? M.hi : nx + ny < 0.35 ? M.light : nx + ny < 0.95 ? M.base : M.dark));
  s.hline(13, 19, 10, M.dark); // chin shadow
  // hair: a cap with a spiky fringe
  s.hline(13, 19, 1, M.base); s.hline(12, 20, 2, M.base); s.hline(11, 21, 3, M.dark);
  s.set(13, 1, M.light); s.set(12, 2, M.light); s.set(14, 2, M.hi);
  for (const fx of [12, 14, 17, 19]) s.set(fx, 4, M.dark);
  s.set(21, 4, M.deep); s.set(11, 4, M.dark); s.set(11, 5, M.dark); s.set(21, 5, M.deep);
  s.set(14, 6, M.deep); s.set(14, 7, M.deep); s.set(18, 6, M.deep); s.set(18, 7, M.deep); // eyes
  s.set(13, 8, "#e8c8d8"); s.set(19, 8, "#d8b8c8"); // a hint of blush in the stone
  // arm raising the sword
  s.set(19, 11, M.base); s.set(20, 10, M.base); s.set(21, 9, M.dark); s.set(20, 11, M.dark);
  s.hline(20, 24, 9, M.deep); s.set(20, 9, M.dark); // crossguard
  for (let i = 0; i < 8; i++) { s.set(22 + i * 0.5, 8 - i, M.hi); s.set(23 + i * 0.5, 8 - i, M.dark); }
  s.set(26, 1, M.hi);
  // a little ivy at the plinth foot
  for (const [lx, ly] of [[7, 27], [8, 26], [24, 27], [23, 28]] as const) s.set(lx, ly, LEAF.base);
  place(b, s, x, y, "#4a4262");
}

function crate(s: PixBuf, x0: number, y0: number, w: number, top: number, face: number) {
  // top face (lit), then front face with frame and a diagonal brace
  for (let py = 0; py < top; py++) for (let px = 0; px < w; px++) s.set(x0 + px, y0 + py, py === 0 ? WOOD.hi : px === 0 ? WOOD.hi : WOOD.light);
  for (let py = 0; py < top; py++) if (py > 0) s.set(x0 + w - 1, y0 + py, WOOD.base);
  const fy = y0 + top;
  for (let py = 0; py < face; py++)
    for (let px = 0; px < w; px++) {
      const edge = px <= 1 || px >= w - 2 || py <= 1 || py >= face - 2;
      let c = edge ? WOOD.base : (py % 3 === 2 ? WOOD.deep : WOOD.dark);
      if (edge && (px === 0 || py === 0)) c = WOOD.light;
      if (edge && (px === w - 1 || py === face - 1)) c = WOOD.deep;
      s.set(x0 + px, fy + py, c);
    }
  // brace
  for (let i = 2; i < w - 2; i++) {
    const py = fy + 2 + Math.round(((i - 2) / (w - 5)) * (face - 5));
    s.set(x0 + i, py, WOOD.base); s.set(x0 + i, py + 1, WOOD.deep);
  }
  s.set(x0 + 1, fy, WOOD.hi);
}

function crates(b: PixBuf, x: number, y: number) {
  shadow(b, x + 18, y + 28, 14, 3.5);
  const s = sprite("crates");
  // barrel on the right
  const bx = 24, top = 13, bot = 28;
  for (let py = top; py <= bot; py++) {
    const bulge = 5 + Math.round(Math.sin(((py - top) / (bot - top)) * Math.PI) * 1.2);
    for (let px = bx - bulge; px <= bx + bulge - 1; px++) {
      const d = (px + 0.5 - bx) / bulge;
      let c = d < -0.55 ? WOOD.light : d < 0.2 ? WOOD.base : d < 0.65 ? WOOD.dark : WOOD.deep;
      if ((px - bx + 20) % 3 === 0 && Math.abs(d) < 0.9) c = d < -0.3 ? WOOD.base : WOOD.deep;
      if (py === top + 3 || py === bot - 3) c = d < -0.4 ? IRON.hi : d < 0.4 ? IRON.base : IRON.dark;
      s.set(px, py, c);
    }
  }
  fillE(s, bx, top, 5, 2.2, (nx, ny) => (ny < -0.3 ? WOOD.hi : nx > 0.5 ? WOOD.base : WOOD.light));
  s.hline(bx - 2, bx + 1, top, WOOD.base);
  // crates: big one on the bottom left, a smaller one stacked on it
  crate(s, 2, 14, 16, 4, 11);
  crate(s, 4, 3, 12, 3, 9);
  place(b, s, x, y, WOOD.out);
}

export const DECOR_ART: Record<DecorKind, (b: PixBuf, x: number, y: number) => void> = {
  tree, pine, palm, bush, fountain, lamp, bench, flowers, well, statue, crates,
};
