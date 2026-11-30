/**
 * Procedural CHIBI hero paper-doll layers (64×64 frames, ~2.3 heads tall, 3/4 view facing right).
 * Every layer is drawn per pose from the same skeleton, so layers always line up.
 * See src/lib/sprites/hero-manifest.ts for the sheet format and layer order.
 */
import { KEY_COLORS } from "../../src/lib/character/appearance";
import type { ArmorFamily, ClassId } from "../../src/lib/character/classes";
import { TIERS, type Tier } from "../../src/lib/game/config";
import { FRAME, POSES, type PoseName } from "../../src/lib/sprites/hero-manifest";
import { PixBuf } from "../../src/lib/sprites/pixbuf";

const OUTLINE = "#1a1020";
const [SKIN_HI, SKIN, SKIN_SH] = KEY_COLORS.skin;
const [HAIR_HI, HAIR, HAIR_SH] = KEY_COLORS.hair;
const EYE = KEY_COLORS.eye[0];
const LASH = "#2a1530";
const BLUSH = "#f58fa0";

interface Pose {
  bob: number;
  lean: number;
  front: { x: number; y: number };
  back: { x: number; y: number };
  angle: number; // weapon angle in degrees (0 = right, -90 = up)
  legSpread: number;
}

const POSE_DATA: Record<PoseName, Pose> = {
  idle0: { bob: 0, lean: 0, front: { x: 41, y: 45 }, back: { x: 23, y: 45 }, angle: -70, legSpread: 0 },
  idle1: { bob: 0, lean: 0, front: { x: 41, y: 45 }, back: { x: 23, y: 45 }, angle: -68, legSpread: 0 },
  idle2: { bob: 1, lean: 0, front: { x: 41, y: 46 }, back: { x: 23, y: 46 }, angle: -66, legSpread: 0 },
  idle3: { bob: 1, lean: 0, front: { x: 41, y: 46 }, back: { x: 23, y: 46 }, angle: -68, legSpread: 0 },
  attack0: { bob: 0, lean: -1, front: { x: 37, y: 31 }, back: { x: 22, y: 42 }, angle: -135, legSpread: 1 },
  attack1: { bob: 0, lean: 1, front: { x: 46, y: 37 }, back: { x: 24, y: 44 }, angle: -35, legSpread: 2 },
  attack2: { bob: 1, lean: 2, front: { x: 47, y: 44 }, back: { x: 25, y: 45 }, angle: 25, legSpread: 2 },
  cast0: { bob: 0, lean: 0, front: { x: 45, y: 37 }, back: { x: 42, y: 40 }, angle: -60, legSpread: 1 },
  cast1: { bob: -1, lean: 1, front: { x: 47, y: 33 }, back: { x: 44, y: 36 }, angle: -72, legSpread: 1 },
  hurt: { bob: 1, lean: -2, front: { x: 37, y: 45 }, back: { x: 19, y: 41 }, angle: -105, legSpread: 0 },
};

/** Chibi skeleton: big head (23 px), small torso, short legs. Ground is y = 61. */
function skeleton(p: Pose) {
  const cx = 32 + p.lean;
  const top = 11 + p.bob;
  return {
    head: { cx, top },
    torso: { x: 26 + p.lean, y: 35 + p.bob, w: 13, h: 12 - p.bob },
    frontShoulder: { x: 37 + p.lean, y: 37 + p.bob },
    backShoulder: { x: 27 + p.lean, y: 37 + p.bob },
    backLeg: { x: 27 - p.legSpread, y: 47 },
    frontLeg: { x: 33 + p.legSpread, y: 47 },
  };
}
type Head = ReturnType<typeof skeleton>["head"];

function blob(b: PixBuf, cx: number, cy: number, rx: number, ry: number, c: string, pow = 2.6) {
  for (let y = -ry; y <= ry; y++)
    for (let x = -rx; x <= rx; x++)
      if (Math.pow(Math.abs(x) / (rx + 0.4), pow) + Math.pow(Math.abs(y) / (ry + 0.4), pow) <= 1) b.set(cx + x, cy + y, c);
}

function clear(b: PixBuf, x0: number, y0: number, x1: number, y1: number) {
  for (let y = Math.max(0, y0); y <= Math.min(FRAME - 1, y1); y++)
    for (let x = Math.max(0, x0); x <= Math.min(FRAME - 1, x1); x++) b.data.fill(0, (y * FRAME + x) * 4, (y * FRAME + x) * 4 + 4);
}

function thickLine(b: PixBuf, x0: number, y0: number, x1: number, y1: number, c: string, width = 3) {
  const r = (width - 1) / 2;
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps;
    const y = y0 + ((y1 - y0) * i) / steps;
    for (let dy = -Math.floor(r); dy <= Math.ceil(r); dy++) for (let dx = -Math.floor(r); dx <= Math.ceil(r); dx++) b.set(x + dx, y + dy, c);
  }
}

function stroke(b: PixBuf, ox: number, oy: number, angle: number, from: number, to: number, w: number, c: string) {
  const rad = (angle * Math.PI) / 180;
  const dx = Math.cos(rad), dy = Math.sin(rad);
  const px = -dy, py = dx;
  for (let t = from; t <= to; t += 0.5) for (let s = -w; s <= w; s += 0.5) b.set(ox + dx * t + px * s, oy + dy * t + py * s, c);
}

function along(ox: number, oy: number, angle: number, t: number, s = 0) {
  const rad = (angle * Math.PI) / 180;
  return { x: ox + Math.cos(rad) * t - Math.sin(rad) * s, y: oy + Math.sin(rad) * t + Math.cos(rad) * s };
}

function sheet(draw: (b: PixBuf, p: Pose, pose: PoseName, row: number) => void, opts: { outline?: boolean; rows?: number } = {}) {
  const rows = opts.rows ?? 1;
  const out = new PixBuf(FRAME * POSES.length, FRAME * rows);
  for (let row = 0; row < rows; row++)
    POSES.forEach((pose, i) => {
      const f = new PixBuf(FRAME, FRAME);
      draw(f, POSE_DATA[pose], pose, row);
      if (opts.outline !== false) f.outline(OUTLINE);
      out.blit(f, i * FRAME, row * FRAME);
    });
  return out;
}

// ───────────────────────────── Body ─────────────────────────────

function drawHead(b: PixBuf, h: Head) {
  const cy = h.top + 11;
  blob(b, h.cx, cy, 12, 11, SKIN, 2.4);
  for (let y = cy + 7; y <= cy + 11; y++) clear(b, h.cx - 12, y, h.cx - 13 + (y - (cy + 7)) * 2, y); // softer chin on the far side
  for (let y = cy - 7; y <= cy + 6; y++) b.set(h.cx - 12, y, SKIN_SH);
  b.hline(h.cx - 8, h.cx + 4, cy - 10, SKIN_HI);
  blob(b, h.cx - 11, cy + 2, 2, 3, SKIN_SH, 2); // ear
}

function drawBody(b: PixBuf, p: Pose, bodyType: number) {
  const s = skeleton(p);
  const wide = bodyType === 1 ? 1 : 0;
  thickLine(b, s.backShoulder.x, s.backShoulder.y, p.back.x, p.back.y, SKIN_SH, 4);
  for (const [i, leg] of [s.backLeg, s.frontLeg].entries()) {
    b.rect(leg.x, leg.y, 4 + wide, 10, i === 0 ? SKIN_SH : SKIN);
    b.rect(leg.x - (i === 0 ? 1 : 0), 57, 6 + wide, 4, i === 0 ? "#5a3a2a" : "#7a4a32");
  }
  const t = s.torso;
  b.rect(t.x - wide, t.y + 1, t.w + wide * 2, t.h - 1, "#efe3c8");
  b.hline(t.x + 1, t.x + t.w - 2, t.y, "#efe3c8");
  b.vline(t.x - wide, t.y + 2, t.y + t.h - 1, "#cbbd9d");
  b.rect(t.x - wide, t.y + t.h - 2, t.w + wide * 2, 3, "#8a6a4e"); // shorts
  b.rect(s.head.cx - 2, s.head.top + 21, 5, 4, SKIN_SH); // neck
  drawHead(b, s.head);
  thickLine(b, s.frontShoulder.x, s.frontShoulder.y, p.front.x, p.front.y, SKIN, 4);
  blob(b, p.front.x, p.front.y, 2, 2, SKIN_HI, 2);
  blob(b, p.back.x, p.back.y, 2, 2, SKIN_SH, 2);
}

// ───────────────────────────── Face (row 0 open, row 1 blink) ─────────────────────────────

function drawEye(b: PixBuf, x: number, y: number, w: number, closed: boolean, fierce: boolean) {
  if (closed) {
    b.hline(x - 1, x + w - 1, y + 4, LASH);
    b.set(x - 1, y + 3, LASH);
    return;
  }
  b.hline(x - 1, x + w, y, LASH);
  if (fierce) b.set(x + w, y - 1, LASH);
  for (let r = 1; r <= 5; r++) {
    b.set(x, y + r, LASH);
    for (let c = 1; c <= w; c++) b.set(x + c - 1 + 1, y + r, r === 5 ? "#ffffff" : EYE);
  }
  b.set(x + 1, y + 3, "#1a1020");
  b.set(x + 2, y + 3, "#1a1020");
  b.set(x + 1, y + 2, "#1a1020");
  b.set(x + w, y + 1, "#ffffff");
  b.set(x + w - 1, y + 1, "#ffffff");
  b.set(x + 1, y + 4, "#ffffff");
  b.hline(x + 1, x + w, y + 6, "#c98a8a");
}

function drawFace(b: PixBuf, p: Pose, face: number, closed: boolean) {
  const h = skeleton(p).head;
  const ey = h.top + 10;
  const hurt = p === POSE_DATA.hurt;
  const fierce = face === 2;
  drawEye(b, h.cx - 5, ey, 3, closed || hurt, fierce);
  drawEye(b, h.cx + 4, ey, 4, closed || hurt, fierce);
  if (fierce) {
    b.line(h.cx - 6, ey - 3, h.cx - 2, ey - 2, HAIR_SH);
    b.line(h.cx + 4, ey - 2, h.cx + 9, ey - 3, HAIR_SH);
  } else {
    b.hline(h.cx - 5, h.cx - 3, ey - 3, HAIR_SH);
    b.hline(h.cx + 5, h.cx + 8, ey - 3, HAIR_SH);
  }
  b.hline(h.cx - 7, h.cx - 6, ey + 8, BLUSH);
  b.hline(h.cx + 9, h.cx + 10, ey + 8, BLUSH);
  const my = ey + 9;
  if (face === 1) {
    b.rect(h.cx + 2, my, 3, 2, "#7a2e2e");
    b.hline(h.cx + 2, h.cx + 4, my, "#ffffff");
  } else if (hurt) {
    b.rect(h.cx + 2, my, 2, 2, "#7a2e2e");
  } else if (fierce) {
    b.hline(h.cx + 1, h.cx + 4, my, "#5a2020");
  } else {
    b.set(h.cx + 2, my, "#9a4a4a");
    b.set(h.cx + 3, my + 1, "#9a4a4a");
    b.set(h.cx + 4, my, "#9a4a4a");
  }
  if (face === 3) for (const [fx, fy] of [[-6, 9], [-4, 10], [8, 9], [10, 10]]) b.set(h.cx + fx, ey + fy, SKIN_SH);
  if (face === 4) b.line(h.cx + 8, ey - 2, h.cx + 10, ey + 4, "#b84a4a");
  if (face === 5) {
    blob(b, h.cx + 3, h.top + 21, 7, 3, HAIR, 2);
    b.hline(h.cx + 1, h.cx + 4, h.top + 19, "#7a2e2e");
  }
}

// ───────────────────────────── Hair (row 0 = behind body, row 1 = front) ─────────────────────────────

function cap(b: PixBuf, h: Head) {
  blob(b, h.cx, h.top + 3, 14, 6, HAIR, 2.2);
  for (let i = 0; i < 7; i++) {
    const x0 = h.cx - 11 + i * 3.7;
    const len = 2 + ((i * 5) % 3);
    for (let d = 0; d < len; d++) {
      const w = Math.max(0, 2 - d);
      for (let k = -w; k <= w; k++) b.set(x0 + k + (i < 3 ? -d * 0.3 : d * 0.3), h.top + 6 + d, d === len - 1 ? HAIR_SH : HAIR);
    }
  }
  for (let y = h.top + 7; y < h.top + 22; y++) {
    b.hline(h.cx - 14, h.cx - 11, y, y > h.top + 18 ? HAIR_SH : HAIR);
    if (y < h.top + 17) b.hline(h.cx + 11, h.cx + 13, y, HAIR);
  }
  for (let x = -6; x <= 3; x++) b.set(h.cx + x, h.top - 1 + Math.round((x * x) / 14), HAIR_HI);
  b.hline(h.cx - 9, h.cx - 8, h.top + 2, HAIR_HI);
}

function drawHairBack(b: PixBuf, p: Pose, style: number) {
  const h = skeleton(p).head;
  const sway = p.bob;
  switch (style) {
    case 2:
      for (let y = h.top + 4; y < 55; y++) {
        const w = 15 - Math.max(0, Math.floor((y - 46) / 2));
        b.hline(h.cx - w, h.cx + w - 3, y, (y + sway) % 7 === 0 ? HAIR_SH : HAIR);
      }
      break;
    case 3:
      blob(b, h.cx - 14, h.top + 9, 4, 4, HAIR, 2);
      for (let i = 0; i < 22; i++) blob(b, h.cx - 16 - Math.sin(i / 7) * 3 + sway, h.top + 11 + i, Math.max(1, 4 - Math.floor(i / 7)), 1, i % 5 === 4 ? HAIR_SH : HAIR, 2);
      b.rect(h.cx - 16, h.top + 9, 3, 3, "#d6453c");
      break;
    case 5:
      for (let y = h.top + 4; y < h.top + 25; y++) b.hline(h.cx - 15, h.cx + 13, y, y > h.top + 22 ? HAIR_SH : HAIR);
      break;
    case 7:
      for (const side of [-1, 1]) {
        const bx = h.cx + side * 15;
        blob(b, bx, h.top + 6, 3, 3, HAIR, 2);
        for (let i = 0; i < 26; i++) blob(b, bx + side * Math.sin(i / 8) * 3 + sway * side, h.top + 9 + i, Math.max(1, 4 - Math.floor(i / 9)), 1, i % 6 === 5 ? HAIR_SH : HAIR, 2);
      }
      break;
    case 0:
    case 1:
    case 8:
      for (let y = h.top + 6; y < h.top + 19; y++) b.hline(h.cx - 14, h.cx + 4, y, HAIR_SH);
      break;
    case 9:
      for (let y = h.top + 6; y < h.top + 17; y++) b.hline(h.cx - 14, h.cx + 2, y, HAIR_SH);
      break;
  }
}

function drawHairFront(b: PixBuf, p: Pose, style: number) {
  const h = skeleton(p).head;
  if (style === 4) {
    for (let y = h.top - 6; y < h.top + 7; y++) b.hline(h.cx - 3, h.cx + 3, y, y < h.top - 3 ? HAIR_HI : HAIR);
    for (let x = h.cx - 10; x <= h.cx + 10; x += 2) b.set(x, h.top + 3, HAIR_SH);
    return;
  }
  if (style === 6) {
    for (let x = h.cx - 9; x <= h.cx + 9; x += 2) for (let y = h.top + 1; y < h.top + 6; y += 2) b.set(x + (y % 4 ? 1 : 0), y, HAIR_SH);
    return;
  }
  cap(b, h);
  if (style === 1)
    for (let i = 0; i < 6; i++) {
      const bx = h.cx - 11 + i * 4.5;
      for (let d = 0; d < 7; d++) for (let k = 0; k <= Math.max(0, 2 - Math.floor(d / 2)); k++) b.set(bx + k - (i < 3 ? d * 0.6 : -d * 0.4), h.top - d + (i % 2), d > 4 ? HAIR_HI : HAIR);
    }
  if (style === 8) for (let i = 0; i < 8; i++) { b.set(h.cx - 12 + i * 3.4, h.top - 2 - (i % 3 === 0 ? 1 : 0), i % 2 ? HAIR_HI : HAIR); b.set(h.cx - 12 + i * 3.4, h.top - 1, HAIR); }
  if (style === 9) {
    blob(b, h.cx - 1, h.top - 4, 5, 4, HAIR, 2);
    b.hline(h.cx - 4, h.cx + 2, h.top - 1, "#c99a3b");
    b.hline(h.cx - 3, h.cx, h.top - 6, HAIR_HI);
  }
  if (style === 7) for (const side of [-1, 1]) b.rect(h.cx + side * 15 - 2, h.top + 4, 4, 3, "#ff6fa8");
}

// ───────────────────────────── Armor ─────────────────────────────

interface TierPal { main: string; light: string; dark: string; trim: string; gem: string }
const TIER_PAL: Record<Tier, TierPal> = {
  common: { main: "#7a6a55", light: "#998770", dark: "#54483a", trim: "#b09a74", gem: "#c9c3b6" },
  uncommon: { main: "#4f8a3c", light: "#6fb055", dark: "#335c27", trim: "#e7d3a6", gem: "#8fff7a" },
  rare: { main: "#3a64b8", light: "#5d8be0", dark: "#243f78", trim: "#d8dde8", gem: "#8fd3ff" },
  epic: { main: "#7a3db8", light: "#9e62e0", dark: "#4f2478", trim: "#f2c94c", gem: "#ffb0f0" },
  legendary: { main: "#d9731f", light: "#f59a45", dark: "#8f4512", trim: "#ffe08a", gem: "#fff3b0" },
  mythic: { main: "#b81f3a", light: "#ff4d5e", dark: "#6e0f22", trim: "#ffe66d", gem: "#6ff7ff" },
  lasauge: { main: "#ffc21a", light: "#fff27a", dark: "#c27a00", trim: "#ffffff", gem: "#ff5cf0" },
};
const TIER_LEVEL: Record<Tier, number> = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, mythic: 5, lasauge: 5 };
const METAL = { light: "#eef2f8", main: "#b4bccb", dark: "#7a8296" };

function sleeve(b: PixBuf, sx: number, sy: number, hx: number, hy: number, col: string, frac: number, width: number) {
  thickLine(b, sx, sy, sx + (hx - sx) * frac, sy + (hy - sy) * frac, col, width);
}

function drawChest(b: PixBuf, p: Pose, family: ArmorFamily, tier: Tier) {
  const s = skeleton(p);
  const c = TIER_PAL[tier];
  const lvl = TIER_LEVEL[tier];
  const t = s.torso;
  sleeve(b, s.backShoulder.x, s.backShoulder.y, p.back.x, p.back.y, c.dark, family === "cloth" ? 0.8 : 0.5, family === "cloth" ? 6 : 5);
  if (family === "cloth") {
    for (let y = t.y; y < 56; y++) {
      const flare = Math.max(0, Math.floor((y - (t.y + 8)) / 2));
      b.hline(t.x - 1 - flare, t.x + t.w + flare, y, y === 55 ? c.trim : y > t.y + 10 && (y * 3 + t.x) % 11 === 0 ? c.dark : c.main);
    }
    b.vline(t.x + 6, t.y + 3, 55, c.trim);
    b.hline(t.x, t.x + t.w - 1, t.y + 10, lvl >= 2 ? c.trim : c.dark);
    blob(b, t.x + 6, t.y + 1, 5, 2, c.light, 2);
    if (lvl >= 3) for (let y = t.y + 13; y < 54; y += 3) { b.set(t.x + 3, y, c.gem); b.set(t.x + 10, y, c.gem); }
    if (lvl >= 4) { blob(b, t.x - 1, t.y + 2, 3, 3, c.light, 2); blob(b, t.x + t.w, t.y + 2, 3, 3, c.light, 2); }
  } else if (family === "leather") {
    b.rect(t.x - 1, t.y, t.w + 2, t.h + 1, c.main);
    b.vline(t.x - 1, t.y, t.y + t.h, c.dark);
    b.line(t.x, t.y + 1, t.x + t.w - 1, t.y + t.h - 2, c.dark);
    b.rect(t.x + 4, t.y, 5, 3, c.light);
    for (let i = 0; i < 4; i++) b.rect(t.x - 1 + i * 4, t.y + t.h, 3, 3 + (lvl >= 2 ? 2 : 0), i % 2 ? c.dark : c.main);
    if (lvl >= 2) { blob(b, t.x - 1, t.y + 2, 3, 2, c.light, 2); blob(b, t.x + t.w, t.y + 2, 3, 2, c.light, 2); }
    if (lvl >= 3) b.set(t.x + 7, t.y + 5, c.gem);
    if (lvl >= 4) b.hline(t.x - 1, t.x + t.w, t.y + 1, c.trim);
  } else {
    b.rect(t.x - 1, t.y, t.w + 2, t.h + 1, METAL.main);
    b.vline(t.x - 1, t.y, t.y + t.h, METAL.dark);
    b.hline(t.x, t.x + t.w, t.y, METAL.light);
    b.rect(t.x + 4, t.y + 3, 6, t.h - 2, lvl >= 1 ? c.main : "#7a5a3a");
    b.vline(t.x + 7, t.y + 3, t.y + t.h, lvl >= 1 ? c.trim : METAL.dark);
    for (let i = 0; i < 4; i++) b.rect(t.x - 1 + i * 4, t.y + t.h, 3, 4, i % 2 ? METAL.dark : METAL.main);
    const pr = 3 + Math.min(2, Math.floor(lvl / 2));
    blob(b, s.backShoulder.x - 1, s.backShoulder.y - 1, pr, pr - 1, lvl >= 1 ? c.dark : METAL.dark, 2);
    blob(b, s.frontShoulder.x + 1, s.frontShoulder.y - 1, pr, pr - 1, lvl >= 1 ? c.light : METAL.light, 2);
    if (lvl >= 3) b.rect(t.x + 6, t.y + 5, 2, 2, c.gem);
    if (lvl >= 4) for (let k = 0; k < 3; k++) b.set(s.frontShoulder.x + 1 + k, s.frontShoulder.y - pr - 1 - k, c.trim);
  }
  if (lvl >= 5) {
    b.set(t.x + 2, t.y + 3, c.gem);
    b.set(t.x + 10, t.y + 6, c.gem);
    b.set(t.x + 3, t.y + 8, "#ffffff");
  }
  sleeve(b, s.frontShoulder.x, s.frontShoulder.y, p.front.x, p.front.y, family === "plate" ? METAL.main : c.light, family === "cloth" ? 0.75 : 0.5, family === "cloth" ? 6 : 5);
}

function drawPants(b: PixBuf, p: Pose, family: ArmorFamily, tier: Tier) {
  const s = skeleton(p);
  const c = TIER_PAL[tier];
  const lvl = TIER_LEVEL[tier];
  for (const [i, leg] of [s.backLeg, s.frontLeg].entries()) {
    const shade = i === 0;
    const col = family === "plate" ? (shade ? METAL.dark : METAL.main) : shade ? c.dark : c.main;
    b.rect(leg.x - 1, 46, 6, 11, col);
    if (family === "cloth") b.rect(leg.x - 2, 54, 7, 2, col);
    if (family === "plate") b.rect(leg.x - 1, 51, 6, 2, lvl >= 1 ? c.main : METAL.light);
    if (lvl >= 3 && !shade) b.vline(leg.x + 3, 47, 55, c.trim);
  }
  b.rect(s.backLeg.x - 1, 45, s.frontLeg.x - s.backLeg.x + 6, 3, family === "plate" ? METAL.main : c.main);
}

function drawBoots(b: PixBuf, p: Pose, family: ArmorFamily, tier: Tier) {
  const s = skeleton(p);
  const c = TIER_PAL[tier];
  const lvl = TIER_LEVEL[tier];
  for (const [i, leg] of [s.backLeg, s.frontLeg].entries()) {
    const shade = i === 0;
    const base = family === "plate" ? (shade ? METAL.dark : METAL.main) : shade ? c.dark : c.main;
    b.rect(leg.x - (shade ? 2 : 0), 53, 6 + (shade ? 0 : 1), 6, base);
    blob(b, leg.x + (shade ? 1 : 4), 59, 3, 2, base, 2);
    b.hline(leg.x - (shade ? 2 : 0), leg.x + 4 + (shade ? 0 : 1), 53, lvl >= 1 ? c.light : base);
    if (lvl >= 3 && !shade) b.set(leg.x + 2, 55, c.gem);
    if (lvl >= 4 && !shade) { b.set(leg.x + 6, 52, c.trim); b.set(leg.x + 7, 51, c.trim); }
  }
}

function drawHelmet(b: PixBuf, p: Pose, family: ArmorFamily, tier: Tier) {
  const h = skeleton(p).head;
  const c = TIER_PAL[tier];
  const lvl = TIER_LEVEL[tier];
  if (family === "cloth") {
    blob(b, h.cx, h.top + 3, 17, 3, c.dark, 2);
    b.hline(h.cx - 16, h.cx + 16, h.top + 3, c.main);
    const height = 8 + lvl;
    for (let i = 0; i < height; i++) {
      const w = Math.max(1, 11 - Math.floor((i * 10) / height));
      const off = Math.floor((i * i) / (height * 2.2));
      b.hline(h.cx - w - off, h.cx + w - off - 2, h.top + 1 - i, i === 1 ? c.trim : c.main);
    }
    b.set(h.cx - 2 - Math.floor(height / 2.2), h.top + 1 - height, c.gem);
    if (lvl >= 2) b.rect(h.cx + 4, h.top - 2, 3, 3, c.gem);
    if (lvl >= 4) for (let k = 0; k < 3; k++) b.set(h.cx - 9 + k * 4, h.top + 3, c.trim);
  } else if (family === "leather") {
    blob(b, h.cx, h.top + 6, 14, 9, c.main, 2.2);
    for (let y = h.top + 6; y < h.top + 22; y++) b.hline(h.cx - 15, h.cx - 11, y, c.main);
    b.hline(h.cx - 9, h.cx + 9, h.top - 2, c.light);
    clear(b, h.cx - 10, h.top + 9, h.cx + 12, h.top + 24);
    b.hline(h.cx - 10, h.cx + 12, h.top + 9, c.dark);
    if (lvl >= 2) for (const side of [-1, 1]) { b.set(h.cx + side * 8, h.top - 4, c.main); b.set(h.cx + side * 8, h.top - 5, c.main); b.set(h.cx + side * 8, h.top - 6, c.light); }
    if (lvl >= 3) b.set(h.cx, h.top, c.gem);
    if (lvl >= 5) b.hline(h.cx - 4, h.cx + 4, h.top - 3, c.gem);
  } else {
    blob(b, h.cx, h.top + 6, 14, 8, METAL.main, 2.4);
    b.hline(h.cx - 9, h.cx + 9, h.top - 2, METAL.light);
    clear(b, h.cx - 10, h.top + 9, h.cx + 12, h.top + 24);
    for (let y = h.top + 9; y < h.top + 20; y++) b.hline(h.cx - 14, h.cx - 11, y, METAL.dark);
    b.hline(h.cx - 11, h.cx + 12, h.top + 9, lvl >= 1 ? c.main : METAL.dark);
    b.rect(h.cx - 1, h.top - 3, 3, 12, lvl >= 1 ? c.main : METAL.dark);
    if (lvl >= 2) blob(b, h.cx - 3, h.top - 6, 4, 3, c.light, 2);
    if (lvl >= 4) for (const side of [-1, 1]) { b.line(h.cx + side * 12, h.top + 2, h.cx + side * 17, h.top - 4, c.trim); b.line(h.cx + side * 12, h.top + 4, h.cx + side * 18, h.top - 1, c.trim); }
    if (lvl >= 3) b.rect(h.cx, h.top + 2, 2, 2, c.gem);
  }
}

// ───────────────────────────── Weapons & off-hands ─────────────────────────────

function drawWeapon(b: PixBuf, p: Pose, pose: PoseName, cls: ClassId, tier: Tier) {
  const c = TIER_PAL[tier];
  const lvl = TIER_LEVEL[tier];
  const { x, y } = p.front;
  const wood = lvl >= 3 ? c.dark : "#6b4426";
  const blade = lvl === 0 ? "#b4bccb" : lvl >= 4 ? c.light : "#dfe6f0";
  switch (cls) {
    case "wizard": {
      stroke(b, x, y, p.angle, -10, 18, 0.8, wood);
      const tip = along(x, y, p.angle, 20);
      const r = 2 + Math.min(2, Math.floor(lvl / 2));
      blob(b, tip.x, tip.y, r + 1, r + 1, c.dark, 2);
      blob(b, tip.x, tip.y, r, r, c.gem, 2);
      b.set(tip.x - 1, tip.y - 1, "#ffffff");
      if (lvl >= 2) {
        const l = along(x, y, p.angle, 17, 4), rr = along(x, y, p.angle, 17, -4);
        b.line(tip.x, tip.y, l.x, l.y, c.trim);
        b.line(tip.x, tip.y, rr.x, rr.y, c.trim);
      }
      if (lvl >= 4) {
        const base = along(x, y, p.angle, 15);
        for (const sd of [6, -6]) { const w = along(x, y, p.angle, 13, sd); b.line(base.x, base.y, w.x, w.y, c.light); }
      }
      break;
    }
    case "rogue":
      for (const [hx, hy, a] of [[x, y, p.angle + 15], [p.back.x, p.back.y, p.angle + 35]] as const) {
        stroke(b, hx, hy, a, -3, 0, 0.8, "#3a2614");
        stroke(b, hx, hy, a, 1, 9 + Math.min(3, lvl), 0.9, blade);
        const g = along(hx, hy, a, 1);
        stroke(b, g.x, g.y, a + 90, -3, 3, 0.5, c.trim);
        if (lvl >= 3) { const t = along(hx, hy, a, 6); b.set(t.x, t.y, c.gem); }
      }
      break;
    case "warrior": {
      stroke(b, x, y, p.angle, -4, -1, 0.8, "#3a2614");
      stroke(b, x, y, p.angle, 1, 18 + Math.min(4, lvl), 1.3, blade);
      stroke(b, x, y, p.angle, 2, 17 + Math.min(4, lvl), 0.3, lvl >= 2 ? c.light : "#ffffff");
      const g = along(x, y, p.angle, 0.5);
      stroke(b, g.x, g.y, p.angle + 90, -4, 4, 0.8, lvl >= 1 ? c.trim : METAL.dark);
      const pm = along(x, y, p.angle, -4.5);
      blob(b, pm.x, pm.y, 1, 1, c.gem, 2);
      break;
    }
    case "shaman": {
      stroke(b, x, y, p.angle, -5, 14, 0.8, wood);
      const head = along(x, y, p.angle, 16);
      blob(b, head.x, head.y, 4, 4, lvl >= 2 ? c.main : "#8a6a4a", 3);
      b.set(head.x - 2, head.y - 1, "#140d08");
      b.set(head.x + 1, head.y - 1, "#140d08");
      b.hline(head.x - 2, head.x + 1, head.y + 2, c.trim);
      if (lvl >= 1) { const f = along(x, y, p.angle, 12, 4); b.line(f.x, f.y, f.x - 2, f.y + 6, c.gem); }
      if (lvl >= 3) { const f2 = along(x, y, p.angle, 12, -4); b.line(f2.x, f2.y, f2.x + 2, f2.y + 6, c.light); }
      if (lvl >= 5) { b.set(head.x, head.y - 6, "#ffffff"); b.set(head.x - 1, head.y - 7, c.gem); }
      break;
    }
    case "hunter": {
      const drawn = pose === "attack0" || pose === "attack1";
      const aim = pose === "hurt" ? -40 : pose.startsWith("cast") ? -20 : 0;
      const half = 12 + Math.min(3, lvl);
      const pts: { x: number; y: number }[] = [];
      for (let i = -half; i <= half; i++) pts.push(along(x, y, aim + 90, i, -4.5 * (1 - (i / half) ** 2) + 2));
      for (let i = 1; i < pts.length; i++) {
        b.line(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, i % 5 === 0 && lvl >= 2 ? c.trim : wood);
        b.line(pts[i - 1].x + 1, pts[i - 1].y, pts[i].x + 1, pts[i].y, wood);
      }
      const top = pts[0], bottom = pts[pts.length - 1];
      const nock = drawn ? along(x, y, aim, -6) : along(x, y, aim, 2);
      b.line(top.x, top.y, nock.x, nock.y, "#e8e0d0");
      b.line(bottom.x, bottom.y, nock.x, nock.y, "#e8e0d0");
      if (drawn) {
        stroke(b, nock.x, nock.y, aim, 0, 18, 0.3, "#c9a26b");
        const head = along(nock.x, nock.y, aim, 18);
        b.rect(head.x, head.y - 1, 3, 3, METAL.main);
      }
      if (lvl >= 3) { b.set(top.x, top.y, c.gem); b.set(bottom.x, bottom.y, c.gem); }
      break;
    }
  }
}

function drawOffhand(b: PixBuf, p: Pose, cls: ClassId, tier: Tier) {
  const c = TIER_PAL[tier];
  const lvl = TIER_LEVEL[tier];
  const { x, y } = p.back;
  switch (cls) {
    case "warrior": {
      const sx = x - 5, sy = y - 8, w = 10 + (lvl >= 3 ? 1 : 0);
      for (let r = 0; r < 14; r++) {
        const inset = r > 9 ? r - 9 : 0;
        b.hline(sx + inset, sx + w - 1 - inset, sy + r, lvl === 0 ? "#7a5a3a" : c.main);
      }
      b.hline(sx, sx + w - 1, sy, METAL.light);
      b.vline(sx, sy, sy + 9, METAL.main);
      b.vline(sx + w - 1, sy, sy + 9, METAL.dark);
      b.rect(sx + 4, sy + 3, 2, 7, lvl >= 2 ? c.trim : METAL.main);
      b.rect(sx + 2, sy + 5, 6, 2, lvl >= 2 ? c.trim : METAL.main);
      if (lvl >= 4) blob(b, sx + 5, sy + 6, 1, 1, c.gem, 2);
      break;
    }
    case "wizard":
      b.rect(x - 4, y - 6, 8, 9, c.main);
      b.vline(x - 4, y - 6, y + 2, c.light);
      b.rect(x - 2, y - 3, 3, 3, c.gem);
      b.hline(x - 3, x + 3, y - 6, c.trim);
      break;
    case "shaman":
      blob(b, x, y - 5, 3 + (lvl >= 3 ? 1 : 0), 3 + (lvl >= 3 ? 1 : 0), c.gem, 2);
      b.set(x - 1, y - 6, "#ffffff");
      break;
    case "hunter": {
      const t = skeleton(p).torso;
      b.rect(t.x - 4, t.y - 4, 5, 14, "#5e3a20");
      for (const dx of [0, 2, 4]) { b.vline(t.x - 4 + dx, t.y - 8, t.y - 4, "#c9a26b"); b.set(t.x - 4 + dx, t.y - 9, c.gem); }
      b.hline(t.x - 4, t.x, t.y + 3, c.main);
      break;
    }
    case "rogue":
      blob(b, x - 1, y - 2, 4, 4, lvl === 0 ? "#7a5a3a" : c.main, 2);
      b.set(x - 1, y - 2, c.gem);
      break;
  }
}

function hexRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function drawAmulet(b: PixBuf, p: Pose, tier: Tier) {
  const s = skeleton(p);
  const c = TIER_PAL[tier];
  const lvl = TIER_LEVEL[tier];
  const cx = s.torso.x + 7, cy = s.torso.y + 4;
  b.line(cx - 4, s.torso.y, cx, cy - 1, "#c99a3b");
  b.line(cx + 3, s.torso.y, cx, cy - 1, "#c99a3b");
  if (lvl >= 4)
    for (let dy = -5; dy <= 5; dy++)
      for (let dx = -5; dx <= 5; dx++) {
        const d = Math.hypot(dx, dy);
        if (d > 2.5 && d <= 5) b.set(cx + dx, cy + 1 + dy, [...hexRgb(c.gem), Math.round(120 - d * 18)] as [number, number, number, number]);
      }
  blob(b, cx, cy + 1, 2, 2, c.dark, 2);
  b.set(cx, cy + 1, c.gem);
  if (lvl >= 2) b.set(cx - 1, cy, c.light);
  if (lvl >= 3) b.set(cx, cy + 4, c.gem);
}

function drawCape(b: PixBuf, p: Pose, family: ArmorFamily, tier: Tier) {
  const s = skeleton(p);
  const c = TIER_PAL[tier];
  const lvl = TIER_LEVEL[tier];
  const top = s.torso.y;
  const len = 21 + Math.min(3, lvl);
  for (let i = 0; i < len; i++) {
    const half = 6 + Math.floor(i / 3);
    const cx = s.torso.x + 5 - Math.floor(i / 4) + Math.round(Math.sin(i / 4 + p.bob));
    b.hline(cx - half, cx + half - 4, top + i, i === len - 1 && lvl >= 2 ? c.trim : i % 6 === 5 ? c.dark : c.main);
  }
  b.hline(s.torso.x - 3, s.torso.x + s.torso.w + 1, top, family === "plate" ? METAL.light : c.light);
  if (lvl >= 5) for (let i = 4; i < len; i += 4) b.set(s.torso.x - 2 - Math.floor(i / 3), top + i, c.gem);
}

function drawGloves(b: PixBuf, p: Pose, family: ArmorFamily, tier: Tier) {
  const c = TIER_PAL[tier];
  const lvl = TIER_LEVEL[tier];
  const col = family === "plate" ? METAL.main : family === "leather" ? "#5e3a20" : c.main;
  for (const [h, shade] of [[p.back, true], [p.front, false]] as const) {
    blob(b, h.x, h.y, 2, 2, shade ? c.dark : col, 2);
    b.rect(h.x - 3, h.y - 4, 6, 2, lvl >= 1 ? c.main : col);
    if (lvl >= 3 && !shade) b.set(h.x, h.y - 4, c.gem);
  }
}

function drawBelt(b: PixBuf, p: Pose, _family: ArmorFamily, tier: Tier) {
  const t = skeleton(p).torso;
  const c = TIER_PAL[tier];
  const lvl = TIER_LEVEL[tier];
  const y = t.y + t.h - 3;
  b.rect(t.x - 2, y, t.w + 4, 3, lvl >= 2 ? c.dark : "#3a2614");
  b.rect(t.x + 5, y - 1, 4, 5, lvl >= 1 ? c.trim : "#8a8f9c");
  if (lvl >= 3) b.set(t.x + 7, y + 1, c.gem);
  if (lvl >= 4) b.rect(t.x - 2, y + 3, 3, 4, c.main);
}

// ───────────────────────────── Build ─────────────────────────────

export function buildHeroSprites(): Record<string, PixBuf> {
  const out: Record<string, PixBuf> = {};
  for (const bt of [0, 1]) out[`hero/body-${bt}.png`] = sheet((b, p) => drawBody(b, p, bt));
  for (let f = 0; f < 6; f++) out[`hero/face-${f}.png`] = sheet((b, p, _pose, row) => drawFace(b, p, f, row === 1), { outline: false, rows: 2 });
  for (let h = 0; h < 10; h++) out[`hero/hair-${h}.png`] = sheet((b, p, _pose, row) => (row === 0 ? drawHairBack(b, p, h) : drawHairFront(b, p, h)), { rows: 2 });
  for (const fam of ["cloth", "leather", "plate"] as ArmorFamily[])
    for (const tier of TIERS) {
      out[`hero/chest-${fam}-${tier}.png`] = sheet((b, p) => drawChest(b, p, fam, tier));
      out[`hero/pants-${fam}-${tier}.png`] = sheet((b, p) => drawPants(b, p, fam, tier));
      out[`hero/helmet-${fam}-${tier}.png`] = sheet((b, p) => drawHelmet(b, p, fam, tier));
      out[`hero/cape-${fam}-${tier}.png`] = sheet((b, p) => drawCape(b, p, fam, tier));
      out[`hero/gloves-${fam}-${tier}.png`] = sheet((b, p) => drawGloves(b, p, fam, tier));
      out[`hero/boots-${fam}-${tier}.png`] = sheet((b, p) => drawBoots(b, p, fam, tier));
      out[`hero/belt-${fam}-${tier}.png`] = sheet((b, p) => drawBelt(b, p, fam, tier));
    }
  for (const cls of ["wizard", "rogue", "warrior", "shaman", "hunter"] as ClassId[])
    for (const tier of TIERS) {
      out[`hero/weapon-${cls}-${tier}.png`] = sheet((b, p, pose) => drawWeapon(b, p, pose, cls, tier));
      out[`hero/offhand-${cls}-${tier}.png`] = sheet((b, p) => drawOffhand(b, p, cls, tier));
    }
  for (const tier of TIERS) out[`hero/amulet-${tier}.png`] = sheet((b, p) => drawAmulet(b, p, tier), { outline: false });
  return out;
}
