/**
 * Town ground: grass, cobbled roads, the plaza (with a decorative ring around the fountain), the pond and the
 * town wall around the edge. Top-down 3/4 view, light from the top-left. All texture is seeded / hashed from
 * world coordinates, so the output is deterministic and seamless across tiles.
 */
import { PixBuf, artRng, type RGBA } from "../../../src/lib/sprites/pixbuf";
import { MAP_H, MAP_W, TILE, WATER, groundAt, type Ground } from "../../../src/lib/town/layout";

// ── palettes (hue-shifted ramps: shadows lean blue/purple, highlights warm) ──
const GRASS = { deep: "#3d7d4a", dark: "#559a45", base: "#6cb24c", light: "#86c556", tip: "#a6d867", lip: "#3a7448" };
const ROAD = { mortar: "#9a8274", shadow: "#bb9f86", tones: ["#d4ba98", "#dbc4a1", "#cdb293"], light: "#eedcba" };
const PLAZA_C = { grout: "#c2ab92", shade: "#d9c6a8", tones: ["#ecdfc4", "#e6d6b8", "#efe5cd"], light: "#faf3e1" };
const RING = { grout: "#a8756a", tones: ["#d98e62", "#cf8058", "#e09c6c"], light: "#f0b884", edge: "#9e8a86", edgeLight: "#d8ccbe" };
const KERB = { dark: "#8e7a78", base: "#cbbca6", light: "#e8ddca" };
const WATER_C = { deep: "#3468b4", base: "#4389d2", mid: "#5299dc", light: "#86c4f0", hi: "#d4f0ff" };
const RIM = { out: "#6c5c6c", dark: "#9a8a8e", base: "#c6b8a8", light: "#e4d8c6", face: "#8e7e86", faceDark: "#6e6070" };
const WALL = { out: "#5a4c5c", dark: "#7e7080", face: "#a09088", faceLight: "#b8a898", cap: "#cdbfac", capLight: "#e2d6c2", mortar: "#6e6070" };
const SHADOW: RGBA = [46, 34, 88, 70];

// ── deterministic hashing / value noise ──
function hash(x: number, y: number, s = 0) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function noise(x: number, y: number, cell: number, s: number) {
  const gx = x / cell, gy = y / cell;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  let fx = gx - ix, fy = gy - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

type Kind = Ground | "wall";
const kindAt = (tx: number, ty: number): Kind => {
  if (tx <= 0 || ty <= 0 || tx >= MAP_W - 1 || ty >= MAP_H - 1) return "wall";
  return groundAt(tx, ty);
};
const paved = (k: Kind) => k === "road" || k === "plaza";

// ── grass ──
function grassPx(px: number, py: number): string {
  const n = noise(px, py, 22, 1) * 0.65 + noise(px, py, 9, 2) * 0.35;
  if (n > 0.68) return GRASS.light;
  if (n < 0.3) return GRASS.dark;
  return GRASS.base;
}

// ── cobbles: rows of rounded stones in running bond, precomputed per row ──
const COB_H = 5;
const cobRows: { start: Int16Array; width: Int8Array; tone: Int8Array }[] = [];
{
  const W = MAP_W * TILE;
  const rng = artRng(7331);
  for (let r = 0; r * COB_H < MAP_H * TILE; r++) {
    const start = new Int16Array(W), width = new Int8Array(W), tone = new Int8Array(W);
    let x = -Math.floor(rng() * 7);
    while (x < W) {
      const w = 5 + Math.floor(rng() * 4);
      const t = Math.floor(rng() * 3);
      for (let i = 0; i < w; i++) if (x + i >= 0 && x + i < W) { start[x + i] = x; width[x + i] = w; tone[x + i] = t; }
      x += w;
    }
    cobRows.push({ start, width, tone });
  }
}
function cobblePx(px: number, py: number): string {
  const r = Math.floor(py / COB_H), ly = py % COB_H;
  const row = cobRows[r];
  const w = row.width[px], lx = px - row.start[px];
  if (ly === COB_H - 1 || lx === w - 1) return ROAD.mortar;
  const last = w - 2, bot = COB_H - 2;
  if ((lx === 0 || lx === last) && (ly === 0 || ly === bot)) return ROAD.mortar;
  if (ly === 0 || (lx === 0 && ly === 1)) return ROAD.light;
  if (ly === bot || lx === last) return ROAD.shadow;
  return ROAD.tones[row.tone[px]];
}

// ── plaza: large slabs in running bond, plus a terracotta ring / rosette around the fountain ──
const FC = { x: 32 * TILE, y: 25 * TILE }; // fountain centre (tiles 29–34 × 23–26)
const SQUASH = 0.72;
function plazaPx(px: number, py: number): string {
  const dx = px + 0.5 - FC.x, dy = (py + 0.5 - FC.y) / SQUASH;
  const R = Math.hypot(dx, dy);
  if (R < 76) return ringPx(R, Math.atan2(dy, dx));
  const SH = 8, SW = 12;
  const r = Math.floor(py / SH), ly = py % SH;
  const off = (r % 2) * (SW / 2);
  const c = Math.floor((px + off) / SW), lx = (px + off) % SW;
  if (ly === SH - 1 || lx === SW - 1) return PLAZA_C.grout;
  if (ly === 0 || lx === 0) return PLAZA_C.light;
  if (ly === SH - 2) return PLAZA_C.shade;
  const t = hash(c, r, 5);
  return PLAZA_C.tones[t < 0.5 ? 0 : t < 0.8 ? 1 : 2];
}
function ringPx(R: number, a: number): string {
  // outer border
  if (R >= 74) return RING.edge;
  if (R >= 72) return RING.edgeLight;
  // terracotta brick band
  if (R >= 62) {
    if (R >= 71) return RING.edge;
    const arc = ((a + Math.PI) * 67) / 7; // bricks ~7 px long along the ring
    const seg = Math.floor(arc), f = arc - seg;
    if (f < 0.14) return RING.grout;
    if (R >= 69.5) return RING.grout;
    if (R < 63.5) return RING.light;
    return RING.tones[Math.floor(hash(seg, 3, 9) * 3)];
  }
  if (R >= 60) return RING.edge;
  if (R >= 58) return RING.edgeLight;
  // inner rosette: concentric courses of pale stones
  const course = Math.floor(R / 7), lr = R - course * 7;
  if (lr < 1) return PLAZA_C.grout;
  const len = Math.max(1, Math.round((2 * Math.PI * (course * 7 + 3.5)) / 10));
  const arc = ((a + Math.PI) / (2 * Math.PI)) * len + (course % 2) * 0.5;
  const seg = Math.floor(arc), f = arc - seg;
  if (f < 0.1) return PLAZA_C.grout;
  if (lr > 6) return PLAZA_C.light;
  if (lr < 2) return PLAZA_C.shade;
  return PLAZA_C.tones[Math.floor(hash(seg, course, 11) * 3)];
}

// ── pond ──
const POND = WATER[0];
const P = { x0: POND.x * TILE, y0: POND.y * TILE, x1: (POND.x + POND.w) * TILE, y1: (POND.y + POND.h) * TILE, r: 12 };
/** signed distance to the pond's rounded rect (negative inside) */
function pondSd(px: number, py: number) {
  const cx = (P.x0 + P.x1) / 2, cy = (P.y0 + P.y1) / 2;
  const hx = (P.x1 - P.x0) / 2 - P.r, hy = (P.y1 - P.y0) / 2 - P.r;
  const qx = Math.abs(px + 0.5 - cx) - hx, qy = Math.abs(py + 0.5 - cy) - hy;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - P.r;
}
const RIM_W = 5;
function pondPx(px: number, py: number): string | null {
  const sd = pondSd(px, py);
  if (sd > 0) return null; // rounded corner: grass
  if (sd > -RIM_W) {
    if (sd > -1) return RIM.out;
    // stone blocks along the rim
    const horiz = py - P.y0 < 14 || P.y1 - py <= 14;
    const along = horiz ? px - P.x0 : py - P.y0;
    if (along % 9 === 0) return RIM.dark;
    if (sd > -2) return RIM.light;
    if (sd > -4) return RIM.base;
    return RIM.dark;
  }
  // inner face of the far (north) rim, visible in 3/4 view
  const up = pondSd(px, py - 4);
  if (up > -RIM_W) {
    const up2 = pondSd(px, py - 2);
    if (up2 > -RIM_W) return (px - P.x0) % 9 === 4 ? RIM.faceDark : RIM.face;
    return RIM.faceDark;
  }
  // water: darker in the rim's shadow at the top, gentle tone patches below
  if (pondSd(px, py - 7) > -RIM_W) return WATER_C.deep;
  if (pondSd(px - 3, py) > -RIM_W || pondSd(px, py - 10) > -RIM_W) return WATER_C.base;
  // soft horizontal swells
  const n = noise(px * 0.5, py * 1.6, 14, 21) + noise(px, py, 30, 22) * 0.4;
  if (n > 1.02) return WATER_C.mid;
  return WATER_C.base;
}
function paintPondDetails(b: PixBuf) {
  const rng = artRng(4242);
  const inner = (x: number, y: number, m: number) => pondSd(x, y) < -RIM_W - m && pondSd(x, y - 10) < -RIM_W - m;
  // ripples: short light dashes with a bright glint
  let placed = 0;
  for (let i = 0; i < 400 && placed < 16; i++) {
    const x = Math.floor(P.x0 + rng() * (P.x1 - P.x0)), y = Math.floor(P.y0 + rng() * (P.y1 - P.y0));
    const len = 3 + Math.floor(rng() * 4);
    if (!inner(x, y, 3) || !inner(x + len, y, 3)) continue;
    b.hline(x, x + len - 1, y, WATER_C.light);
    b.set(x + 1, y, WATER_C.hi);
    if (len > 4) b.hline(x + 2, x + len - 2, y + 2, WATER_C.mid);
    placed++;
  }
  // lily pads
  const pads = [
    { x: P.x0 + 30, y: P.y0 + 66, r: 5, flower: true },
    { x: P.x0 + 41, y: P.y0 + 75, r: 4, flower: false },
    { x: P.x1 - 40, y: P.y0 + 36, r: 5, flower: false },
    { x: P.x1 - 29, y: P.y0 + 28, r: 4, flower: true },
    { x: P.x0 + 92, y: P.y1 - 22, r: 4, flower: false },
  ];
  for (const p of pads) {
    const ry = Math.max(2, Math.round(p.r * 0.7));
    for (let y = -ry - 1; y <= ry + 1; y++)
      for (let x = -p.r - 1; x <= p.r + 1; x++) {
        const e = (x * x) / (p.r * p.r) + (y * y) / (ry * ry);
        if (e > 1.0) continue;
        // notch cut toward the bottom-right
        if (x > 0 && y > 0 && Math.abs(x - y * (p.r / ry)) < 1.2) { b.set(p.x + x, p.y + y, WATER_C.deep); continue; }
        let c = e > 0.6 ? "#3f8a48" : "#5aaa4c";
        if (e > 0.6 && y < 0 && x < 1) c = "#7ec45a";
        if (e <= 0.6 && x + y < -p.r * 0.6) c = "#86cc5e";
        b.set(p.x + x, p.y + y, c);
      }
    // shadow on the water under the pad
    for (let x = -p.r + 1; x <= p.r; x++) b.set(p.x + x, p.y + ry + 1, [30, 60, 130, 90]);
    if (p.flower) {
      const fx = p.x - 1, fy = p.y - 1;
      b.set(fx, fy - 1, "#ffd0e4"); b.set(fx - 1, fy, "#f594bc"); b.set(fx + 1, fy, "#f594bc"); b.set(fx, fy + 1, "#e0709e");
      b.set(fx, fy, "#ffe27a");
    }
  }
}

// ── town wall ──
function wallPx(px: number, py: number, tx: number, ty: number): string {
  const lx = px % TILE, ly = py % TILE;
  if (ty === 0) {
    // front of the north wall: crenellated cap on top, brick face below
    if (ly <= 4) {
      const m = lx % 8;
      const merlon = m < 5;
      if (ly === 0) return merlon ? WALL.out : WALL.dark;
      if (merlon) {
        if (m === 0 || m === 4) return WALL.out;
        if (ly === 1) return WALL.capLight;
        return ly === 4 ? WALL.face : WALL.cap;
      }
      return ly === 4 ? WALL.capLight : WALL.mortar;
    }
    if (ly === 15) return WALL.out;
    const br = Math.floor((ly - 5) / 4), bly = (ly - 5) % 4;
    const bx = (px + (br % 2) * 4) % 8;
    if (bly === 3 || bx === 7) return WALL.dark;
    if (bly === 0 || bx === 0) return WALL.faceLight;
    return hash(Math.floor((px + (br % 2) * 4) / 8), br, 31) < 0.3 ? "#968680" : WALL.face;
  }
  // side and south walls: the walk-top seen from above, parapet on the outer side
  const outer = tx === 0 ? lx : tx === MAP_W - 1 ? 15 - lx : 15 - ly; // distance from the map edge
  const along = tx === 0 || tx === MAP_W - 1 ? py : px;
  const across = tx === 0 || tx === MAP_W - 1 ? lx : ly;
  if (outer <= 4) {
    // parapet merlons
    const m = along % 8;
    if (outer === 0) return WALL.out;
    if (m >= 5) return outer === 4 ? WALL.out : WALL.mortar;
    if (m === 0 || m === 4) return WALL.out;
    if (outer === 4) return WALL.out;
    return outer === 3 ? WALL.capLight : WALL.cap;
  }
  if (outer === 15) return WALL.out; // inner edge
  if (outer === 14) return WALL.dark;
  // flagstones on the walkway
  const fx = across, fy = along % 8;
  const off = Math.floor(along / 8) % 2 ? 3 : 0;
  if (fy === 7 || (fx + off) % 6 === 0) return WALL.mortar;
  if (fy === 0) return WALL.capLight;
  return hash(Math.floor((fx + off) / 6), Math.floor(along / 8), 37) < 0.35 ? WALL.faceLight : WALL.cap;
}

export function paintGround(b: PixBuf) {
  const W = MAP_W * TILE, H = MAP_H * TILE;
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
      const k = kindAt(tx, ty);
      let c: string | null;
      if (k === "wall") c = wallPx(px, py, tx, ty);
      else if (k === "water") c = pondPx(px, py) ?? grassPx(px, py);
      else if (k === "road") c = cobblePx(px, py);
      else if (k === "plaza") c = plazaPx(px, py);
      else c = grassPx(px, py);
      b.set(px, py, c);
    }

  // grass tufts and tiny flowers (only on tiles fully surrounded by grass-ish ground, away from borders)
  const rng = artRng(9001);
  for (let ty = 1; ty < MAP_H - 1; ty++)
    for (let tx = 1; tx < MAP_W - 1; tx++) {
      const roll = rng(), rx = 2 + Math.floor(rng() * 10), ry = 3 + Math.floor(rng() * 9), kind = rng();
      if (kindAt(tx, ty) !== "grass") continue;
      const x = tx * TILE + rx, y = ty * TILE + ry;
      if (roll < 0.34) {
        // tuft: two little blades
        b.set(x, y, GRASS.dark); b.set(x + 1, y - 1, GRASS.dark); b.set(x + 1, y, GRASS.deep);
        b.set(x + 3, y, GRASS.dark); b.set(x + 2, y - 1, GRASS.tip);
        b.set(x + 4, y - 1, GRASS.tip); b.set(x + 4, y, GRASS.dark);
      } else if (roll < 0.43) {
        const petals = kind < 0.45 ? "#fff6ea" : kind < 0.75 ? "#ffd86a" : "#f6a0c4";
        const centre = kind < 0.45 ? "#ffd04a" : kind < 0.75 ? "#f08a3a" : "#fff0f6";
        b.set(x, y - 1, petals); b.set(x - 1, y, petals); b.set(x + 1, y, petals); b.set(x, y + 1, petals);
        b.set(x, y, centre);
        b.set(x + 1, y + 1, GRASS.dark);
      } else if (roll < 0.5) {
        // small pebble
        b.set(x, y, "#d8ccbc"); b.set(x + 1, y, "#b8aaa0"); b.set(x, y + 1, "#9e9098"); b.set(x + 1, y + 1, GRASS.dark);
      }
    }

  // edges: grass lip where grass meets paving, kerb stones on the paved side
  for (let ty = 1; ty < MAP_H - 1; ty++)
    for (let tx = 1; tx < MAP_W - 1; tx++) {
      const k = kindAt(tx, ty);
      const n = kindAt(tx, ty - 1), s = kindAt(tx, ty + 1), w = kindAt(tx - 1, ty), e = kindAt(tx + 1, ty);
      const x0 = tx * TILE, y0 = ty * TILE, x1 = x0 + TILE - 1, y1 = y0 + TILE - 1;
      if (k === "grass") {
        // dark grass lip on the grass side (thicker below, where the grass "ledge" faces the viewer)
        if (paved(s)) { b.hline(x0, x1, y1, GRASS.lip); b.hline(x0, x1, y1 - 1, GRASS.dark); for (let x = x0 + 2; x <= x1; x += 5) b.set(x, y1 - 2, GRASS.dark); }
        if (paved(n)) b.hline(x0, x1, y0, GRASS.dark);
        if (paved(w)) b.vline(x0, y0, y1, GRASS.dark);
        if (paved(e)) b.vline(x1, y0, y1, GRASS.lip);
      } else if (paved(k)) {
        const kerbH = (y: number, xa: number, xb: number, outerRow: boolean) => {
          for (let x = xa; x <= xb; x++) b.set(x, y, outerRow ? KERB.dark : x % 6 === 0 ? KERB.dark : KERB.base);
        };
        const kerbV = (x: number, ya: number, yb: number, outerCol: boolean) => {
          for (let y = ya; y <= yb; y++) b.set(x, y, outerCol ? KERB.dark : y % 6 === 0 ? KERB.dark : KERB.base);
        };
        if (n === "grass") { kerbH(y0, x0, x1, false); b.hline(x0, x1, y0 + 1, KERB.light); for (let x = x0; x <= x1; x++) if (x % 6 === 0) b.set(x, y0 + 1, KERB.dark); }
        if (s === "grass") { kerbH(y1 - 1, x0, x1, false); kerbH(y1, x0, x1, true); }
        if (w === "grass") { kerbV(x0, y0, y1, false); kerbV(x0 + 1, y0, y1, false); b.vline(x0, y0, y1, KERB.light); }
        if (e === "grass") { kerbV(x1 - 1, y0, y1, false); kerbV(x1, y0, y1, true); }
        // concave corners
        if (n !== "grass" && w !== "grass" && kindAt(tx - 1, ty - 1) === "grass") b.rect(x0, y0, 2, 2, KERB.base);
        if (n !== "grass" && e !== "grass" && kindAt(tx + 1, ty - 1) === "grass") b.rect(x1 - 1, y0, 2, 2, KERB.base);
        if (s !== "grass" && w !== "grass" && kindAt(tx - 1, ty + 1) === "grass") b.rect(x0, y1 - 1, 2, 2, KERB.dark);
        if (s !== "grass" && e !== "grass" && kindAt(tx + 1, ty + 1) === "grass") b.rect(x1 - 1, y1 - 1, 2, 2, KERB.dark);
        // a thin seam where road meets plaza
        if (k === "plaza") {
          if (n === "road") b.hline(x0, x1, y0, PLAZA_C.grout);
          if (s === "road") b.hline(x0, x1, y1, PLAZA_C.grout);
          if (w === "road") b.vline(x0, y0, y1, PLAZA_C.grout);
          if (e === "road") b.vline(x1, y0, y1, PLAZA_C.grout);
        }
      }
    }

  paintPondDetails(b);

  // the wall casts a soft shadow onto the ground below and to its right (light from the top-left)
  for (let px = TILE; px < W - TILE; px++) for (let d = 0; d < 4; d++) b.set(px, TILE + d, [SHADOW[0], SHADOW[1], SHADOW[2], SHADOW[3] - d * 16]);
  for (let py = TILE + 4; py < H - TILE; py++) for (let d = 0; d < 3; d++) b.set(TILE + d, py, [SHADOW[0], SHADOW[1], SHADOW[2], SHADOW[3] - d * 20]);
}
