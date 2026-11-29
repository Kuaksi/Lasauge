/**
 * Procedural hero paper-doll layers. Every layer is drawn per pose with the same skeleton,
 * so layers always line up. See src/lib/sprites/hero-manifest.ts for the sheet format.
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

interface Pose {
  bob: number;
  lean: number;
  front: { x: number; y: number };
  back: { x: number; y: number };
  angle: number; // weapon angle in degrees (0 = right, -90 = up)
  legSpread: number;
}

const POSE_DATA: Record<PoseName, Pose> = {
  idle0: { bob: 0, lean: 0, front: { x: 30, y: 30 }, back: { x: 18, y: 30 }, angle: -70, legSpread: 0 },
  idle1: { bob: 0, lean: 0, front: { x: 30, y: 30 }, back: { x: 18, y: 30 }, angle: -68, legSpread: 0 },
  idle2: { bob: 1, lean: 0, front: { x: 30, y: 31 }, back: { x: 18, y: 31 }, angle: -66, legSpread: 0 },
  idle3: { bob: 1, lean: 0, front: { x: 30, y: 31 }, back: { x: 18, y: 31 }, angle: -68, legSpread: 0 },
  attack0: { bob: 0, lean: -1, front: { x: 25, y: 17 }, back: { x: 17, y: 27 }, angle: -135, legSpread: 1 },
  attack1: { bob: 0, lean: 1, front: { x: 33, y: 22 }, back: { x: 19, y: 29 }, angle: -35, legSpread: 2 },
  attack2: { bob: 1, lean: 2, front: { x: 34, y: 29 }, back: { x: 20, y: 30 }, angle: 25, legSpread: 2 },
  cast0: { bob: 0, lean: 0, front: { x: 33, y: 22 }, back: { x: 30, y: 25 }, angle: -60, legSpread: 1 },
  cast1: { bob: -1, lean: 1, front: { x: 35, y: 19 }, back: { x: 31, y: 22 }, angle: -72, legSpread: 1 },
  hurt: { bob: 1, lean: -2, front: { x: 27, y: 30 }, back: { x: 15, y: 27 }, angle: -105, legSpread: 0 },
};

/** Skeleton for a pose: everything derived from bob/lean. */
function skeleton(p: Pose) {
  const hx = 18 + p.lean;
  const hy = 8 + p.bob;
  return {
    head: { x: hx, y: hy, w: 12, h: 11 },
    torso: { x: 19 + p.lean, y: 21 + p.bob, w: 10, h: 11 - p.bob },
    frontShoulder: { x: 27 + p.lean, y: 23 + p.bob },
    backShoulder: { x: 20 + p.lean, y: 23 + p.bob },
    backLeg: { x: 20 - p.legSpread, y: 32 },
    frontLeg: { x: 25 + p.legSpread, y: 32 },
  };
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

/** Paint a stroke along a direction from an origin: t in [from,to], half-width w. */
function stroke(b: PixBuf, ox: number, oy: number, angle: number, from: number, to: number, w: number, c: string) {
  const rad = (angle * Math.PI) / 180;
  const dx = Math.cos(rad), dy = Math.sin(rad);
  const px = -dy, py = dx;
  for (let t = from; t <= to; t += 0.5)
    for (let s = -w; s <= w; s += 0.5) b.set(ox + dx * t + px * s, oy + dy * t + py * s, c);
}

function along(ox: number, oy: number, angle: number, t: number, s = 0) {
  const rad = (angle * Math.PI) / 180;
  return { x: ox + Math.cos(rad) * t - Math.sin(rad) * s, y: oy + Math.sin(rad) * t + Math.cos(rad) * s };
}

function sheet(draw: (b: PixBuf, p: Pose, pose: PoseName) => void, opts: { outline?: boolean; rows?: number; rowDraw?: (b: PixBuf, p: Pose, pose: PoseName, row: number) => void } = {}) {
  const rows = opts.rows ?? 1;
  const out = new PixBuf(FRAME * POSES.length, FRAME * rows);
  for (let row = 0; row < rows; row++)
    POSES.forEach((pose, i) => {
      const f = new PixBuf(FRAME, FRAME);
      if (opts.rowDraw) opts.rowDraw(f, POSE_DATA[pose], pose, row);
      else draw(f, POSE_DATA[pose], pose);
      if (opts.outline !== false) f.outline(OUTLINE);
      out.blit(f, i * FRAME, row * FRAME);
    });
  return out;
}

// ───────────────────────────── Body ─────────────────────────────

function drawBody(b: PixBuf, p: Pose, bodyType: number) {
  const s = skeleton(p);
  const wide = bodyType === 1 ? 1 : 0;
  // back arm (behind torso)
  thickLine(b, s.backShoulder.x, s.backShoulder.y, p.back.x, p.back.y, SKIN_SH, 3);
  // legs
  for (const leg of [s.backLeg, s.frontLeg]) {
    b.rect(leg.x, leg.y, 3 + wide, 12, leg === s.backLeg ? SKIN_SH : SKIN);
    b.rect(leg.x - (leg === s.backLeg ? 1 : 0), 44, 4 + wide, 2, SKIN_SH);
  }
  // torso (underclothes: simple linen so the hero is never bare)
  const t = s.torso;
  b.rect(t.x - wide, t.y, t.w + wide * 2, t.h, "#d8cbb0");
  b.rect(t.x - wide, t.y, 2, t.h, "#b3a68c");
  b.rect(t.x - wide, 30, t.w + wide * 2, 3, "#8a7a5e"); // shorts
  // neck
  b.rect(s.head.x + 4, s.head.y + 11, 4, 2, SKIN_SH);
  // head
  const h = s.head;
  b.rect(h.x + 1, h.y, h.w - 2, h.h, SKIN);
  b.rect(h.x, h.y + 1, h.w, h.h - 2, SKIN);
  b.hline(h.x + 2, h.x + h.w - 3, h.y, SKIN_HI);
  b.vline(h.x, h.y + 2, h.y + h.h - 3, SKIN_SH);
  b.rect(h.x + 1, h.y + h.h - 1, h.w - 2, 1, SKIN_SH);
  // ear
  b.rect(h.x + 3, h.y + 5, 2, 3, SKIN_SH);
  // front arm
  thickLine(b, s.frontShoulder.x, s.frontShoulder.y, p.front.x, p.front.y, SKIN, 3);
  // hands
  b.rect(p.front.x - 1, p.front.y - 1, 3, 3, SKIN_HI);
  b.rect(p.back.x - 1, p.back.y - 1, 3, 3, SKIN_SH);
}

// ───────────────────────────── Face ─────────────────────────────

function drawFace(b: PixBuf, p: Pose, face: number, closed: boolean) {
  const h = skeleton(p).head;
  const ey = h.y + 5;
  const e1 = h.x + 7, e2 = h.x + 10;
  if (closed || p === POSE_DATA.hurt) {
    b.hline(e1 - 1, e1, ey + 1, "#3a2030");
    b.hline(e2 - 1, e2, ey + 1, "#3a2030");
  } else {
    for (const ex of [e1, e2]) {
      b.set(ex - 1, ey, "#ffffff");
      b.set(ex - 1, ey + 1, "#ffffff");
      b.set(ex, ey, EYE);
      b.set(ex, ey + 1, EYE);
    }
  }
  // brows
  const browY = ey - 2;
  if (face === 2) {
    b.line(e1 - 1, browY, e1, browY + 1, HAIR_SH);
    b.line(e2 - 1, browY + 1, e2, browY, HAIR_SH);
  } else {
    b.hline(e1 - 1, e1, browY, HAIR_SH);
    b.hline(e2 - 1, e2, browY, HAIR_SH);
  }
  // nose + mouth
  b.set(h.x + 11, ey + 2, SKIN_SH);
  const my = h.y + 9;
  if (face === 1) {
    b.hline(h.x + 7, h.x + 10, my, "#7a2e2e");
    b.set(h.x + 6, my - 1, "#7a2e2e");
    b.set(h.x + 8, my + 1, "#ffffff");
  } else if (face === 2) {
    b.hline(h.x + 7, h.x + 10, my, "#5a2020");
  } else {
    b.hline(h.x + 8, h.x + 10, my, "#9a4a4a");
  }
  if (face === 3) {
    for (const [fx, fy] of [[7, 7], [9, 8], [11, 7], [6, 8]]) b.set(h.x + fx, h.y + fy, SKIN_SH);
  }
  if (face === 4) b.line(h.x + 9, h.y + 3, h.x + 11, h.y + 7, "#b84a4a");
  if (face === 5) {
    b.rect(h.x + 6, h.y + 8, 6, 3, HAIR);
    b.hline(h.x + 7, h.x + 10, h.y + 9, "#5a2020");
    b.rect(h.x + 4, h.y + 7, 2, 3, HAIR_SH);
  }
}

// ───────────────────────────── Hair ─────────────────────────────

function drawHair(b: PixBuf, p: Pose, style: number) {
  const h = skeleton(p).head;
  const cap = () => {
    b.rect(h.x, h.y - 1, h.w, 4, HAIR);
    b.rect(h.x - 1, h.y + 1, 5, 6, HAIR);
    b.hline(h.x + 2, h.x + h.w - 2, h.y - 1, HAIR_HI);
    b.rect(h.x + h.w - 3, h.y + 2, 2, 2, HAIR); // fringe
    b.set(h.x + 1, h.y + 6, HAIR_SH);
  };
  switch (style) {
    case 0: cap(); break;
    case 1:
      cap();
      for (let i = 0; i < 5; i++) b.line(h.x + 1 + i * 2.5, h.y - 1, h.x + i * 2.5 - 1, h.y - 4 - (i % 2), i % 2 ? HAIR_HI : HAIR);
      break;
    case 2:
      cap();
      b.rect(h.x - 2, h.y + 2, 5, 16, HAIR);
      b.vline(h.x - 2, h.y + 4, h.y + 17, HAIR_SH);
      break;
    case 3:
      cap();
      b.rect(h.x - 2, h.y + 1, 3, 3, HAIR_SH);
      thickLine(b, h.x - 3, h.y + 3, h.x - 5, h.y + 13, HAIR, 3);
      b.set(h.x - 2, h.y + 3, "#d6453c");
      break;
    case 4:
      b.rect(h.x + 3, h.y - 5, 5, 6, HAIR);
      b.hline(h.x + 4, h.x + 7, h.y - 5, HAIR_HI);
      b.rect(h.x + 1, h.y + 1, 2, 4, HAIR_SH);
      break;
    case 5:
      cap();
      b.rect(h.x - 1, h.y + 1, 4, 10, HAIR);
      b.rect(h.x + h.w - 4, h.y + 2, 3, 3, HAIR);
      b.hline(h.x - 1, h.x + 2, h.y + 10, HAIR_SH);
      break;
    case 6:
      for (let x = h.x + 1; x < h.x + h.w - 2; x += 2) b.set(x, h.y, HAIR_SH);
      b.set(h.x + 1, h.y + 2, HAIR_SH);
      break;
    case 7:
      cap();
      for (const off of [0, 3]) {
        for (let y = h.y + 6; y < h.y + 17; y++) b.rect(h.x - 2 + off, y, 2, 1, y % 2 ? HAIR : HAIR_SH);
        b.rect(h.x - 2 + off, h.y + 16, 2, 2, "#c99a3b");
      }
      break;
    case 8:
      cap();
      for (let i = 0; i < 6; i++) b.set(h.x + i * 2, h.y - 2 - (i % 3 === 0 ? 1 : 0), i % 2 ? HAIR_HI : HAIR);
      b.set(h.x - 2, h.y + 3, HAIR);
      b.set(h.x - 2, h.y + 6, HAIR);
      break;
    case 9:
      cap();
      b.rect(h.x + 3, h.y - 5, 5, 4, HAIR);
      b.hline(h.x + 4, h.x + 6, h.y - 5, HAIR_HI);
      b.hline(h.x + 3, h.x + 7, h.y - 2, "#c99a3b");
      break;
  }
}

// ───────────────────────────── Armor ─────────────────────────────

interface TierPal { main: string; light: string; dark: string; trim: string; gem: string }
const TIER_PAL: Record<Tier, TierPal> = {
  common: { main: "#7a6a55", light: "#998770", dark: "#54483a", trim: "#6b5d4a", gem: "#c9c3b6" },
  uncommon: { main: "#4f8a3c", light: "#6fb055", dark: "#335c27", trim: "#c9b98a", gem: "#8fff7a" },
  rare: { main: "#3a64b8", light: "#5d8be0", dark: "#243f78", trim: "#d8dde8", gem: "#8fd3ff" },
  epic: { main: "#7a3db8", light: "#9e62e0", dark: "#4f2478", trim: "#f2c94c", gem: "#e0a8ff" },
  legendary: { main: "#d9731f", light: "#f59a45", dark: "#8f4512", trim: "#ffe08a", gem: "#fff3b0" },
  mythic: { main: "#b81f3a", light: "#ff4d5e", dark: "#6e0f22", trim: "#ffe66d", gem: "#6ff7ff" },
};
const TIER_LEVEL: Record<Tier, number> = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, mythic: 5 };
const METAL = { light: "#e6ebf2", main: "#b4bccb", dark: "#7a8296" };

function drawChest(b: PixBuf, p: Pose, family: ArmorFamily, tier: Tier) {
  const s = skeleton(p);
  const c = TIER_PAL[tier];
  const lvl = TIER_LEVEL[tier];
  const t = s.torso;
  const sleeve = (sx: number, sy: number, hx: number, hy: number, col: string, frac: number) =>
    thickLine(b, sx, sy, sx + (hx - sx) * frac, sy + (hy - sy) * frac, col, 4);
  sleeve(s.backShoulder.x, s.backShoulder.y, p.back.x, p.back.y, c.dark, family === "cloth" ? 0.85 : 0.55);
  if (family === "cloth") {
    // robe down to the knees
    b.rect(t.x - 1, t.y, t.w + 2, 40 - t.y, c.main);
    b.rect(t.x - 2, 33, t.w + 4, 7, c.main);
    b.vline(t.x - 1, t.y, 39, c.dark);
    b.hline(t.x - 2, t.x + t.w + 1, 39, c.trim);
    b.vline(t.x + 6, t.y + 2, 39, c.trim);
    b.rect(t.x, 30, t.w, 2, lvl >= 2 ? c.trim : c.dark); // sash
    if (lvl >= 3) for (let y = 34; y < 39; y += 2) b.set(t.x + 3, y, c.gem);
    if (lvl >= 4) { b.rect(t.x - 2, t.y - 1, t.w + 4, 3, c.light); b.hline(t.x - 2, t.x + t.w + 1, t.y + 1, c.trim); }
  } else if (family === "leather") {
    b.rect(t.x - 1, t.y, t.w + 2, t.h + 1, c.main);
    b.vline(t.x - 1, t.y, t.y + t.h, c.dark);
    b.line(t.x, t.y + 1, t.x + t.w - 1, t.y + t.h - 2, c.dark); // strap
    b.rect(t.x - 1, 30, t.w + 2, 2, "#3a2614"); // belt
    b.rect(t.x + 6, 30, 2, 2, c.trim);
    if (lvl >= 2) { b.rect(t.x + t.w - 3, t.y + 1, 3, 3, c.light); b.rect(t.x - 2, t.y, 3, 3, c.light); }
    if (lvl >= 3) b.set(t.x + 7, t.y + 4, c.gem);
    if (lvl >= 4) b.rect(t.x - 2, t.y + t.h, t.w + 4, 3, c.dark); // tassets
  } else {
    // plate: metal with tier-painted surcoat
    b.rect(t.x - 1, t.y, t.w + 2, t.h + 1, METAL.main);
    b.vline(t.x - 1, t.y, t.y + t.h, METAL.dark);
    b.hline(t.x, t.x + t.w, t.y, METAL.light);
    b.rect(t.x + 3, t.y + 2, 5, t.h - 1, c.main); // tabard
    b.vline(t.x + 5, t.y + 2, t.y + t.h, c.trim);
    b.rect(t.x - 1, 30, t.w + 2, 2, METAL.dark);
    // pauldrons
    const pd = lvl >= 2 ? 3 : 2;
    b.rect(s.frontShoulder.x - 1, s.frontShoulder.y - 2, 4 + pd - 2, pd + 1, lvl >= 1 ? c.light : METAL.light);
    b.rect(s.backShoulder.x - 3, s.backShoulder.y - 2, 4 + pd - 2, pd + 1, lvl >= 1 ? c.dark : METAL.dark);
    if (lvl >= 3) b.set(t.x + 5, t.y + 4, c.gem);
    if (lvl >= 4) { b.set(s.frontShoulder.x + 1, s.frontShoulder.y - 4, c.trim); b.set(s.frontShoulder.x + 2, s.frontShoulder.y - 5, c.trim); }
  }
  if (lvl >= 5) {
    // mythic runes
    b.set(t.x + 2, t.y + 3, c.gem);
    b.set(t.x + 8, t.y + 6, c.gem);
    b.set(t.x + 4, t.y + 8, "#ffffff");
  }
  sleeve(s.frontShoulder.x, s.frontShoulder.y, p.front.x, p.front.y, family === "plate" ? METAL.main : c.light, family === "cloth" ? 0.8 : 0.5);
  if (family === "cloth" && lvl >= 2) {
    const cuff = along(s.frontShoulder.x, s.frontShoulder.y, (Math.atan2(p.front.y - s.frontShoulder.y, p.front.x - s.frontShoulder.x) * 180) / Math.PI, Math.hypot(p.front.x - s.frontShoulder.x, p.front.y - s.frontShoulder.y) * 0.8);
    b.rect(cuff.x - 1, cuff.y - 1, 3, 3, c.trim);
  }
}

function drawPants(b: PixBuf, p: Pose, family: ArmorFamily, tier: Tier) {
  const s = skeleton(p);
  const c = TIER_PAL[tier];
  const lvl = TIER_LEVEL[tier];
  const legCol = family === "plate" ? METAL.main : c.dark;
  for (const [i, leg] of [s.backLeg, s.frontLeg].entries()) {
    const shade = i === 0;
    b.rect(leg.x - 1, 31, 5, 13, shade ? (family === "plate" ? METAL.dark : c.dark) : legCol === c.dark ? c.main : legCol);
    if (family === "plate") {
      b.rect(leg.x - 1, 37, 5, 2, lvl >= 1 ? c.main : METAL.light); // knee
    }
    // boots
    const bootCol = family === "cloth" ? "#5e3a20" : family === "leather" ? "#3a2614" : METAL.dark;
    b.rect(leg.x - (shade ? 2 : 0), 42, 5 + (shade ? 0 : 1), 4, bootCol);
    if (lvl >= 2) b.hline(leg.x - (shade ? 2 : 0), leg.x + 3, 42, c.trim);
    if (lvl >= 4 && !shade) b.set(leg.x + 3, 41, c.gem);
  }
  b.rect(s.backLeg.x, 31, s.frontLeg.x - s.backLeg.x + 3, 3, family === "plate" ? METAL.main : c.main);
  if (lvl >= 3) b.hline(s.backLeg.x, s.frontLeg.x + 2, 33, c.trim);
}

function drawHelmet(b: PixBuf, p: Pose, family: ArmorFamily, tier: Tier) {
  const h = skeleton(p).head;
  const c = TIER_PAL[tier];
  const lvl = TIER_LEVEL[tier];
  if (family === "cloth") {
    // wizard-style hat; taller and more ornate by tier
    b.rect(h.x - 2, h.y + 1, h.w + 4, 2, c.dark); // brim
    const height = 6 + lvl;
    for (let i = 0; i < height; i++) {
      const w = Math.max(2, h.w - 2 - Math.floor((i * (h.w - 3)) / height));
      b.rect(h.x + 2 + Math.floor(i / 3), h.y - i, w, 1, i === 2 ? c.trim : c.main);
    }
    b.set(h.x + 2 + Math.floor(height / 3) + 1, h.y - height, c.gem);
    if (lvl >= 3) b.set(h.x + 5, h.y - 1, c.gem);
  } else if (family === "leather") {
    // hood / cap
    b.rect(h.x - 1, h.y - 2, h.w + 1, 5, c.main);
    b.rect(h.x - 2, h.y, 4, 9, c.main);
    b.hline(h.x, h.x + h.w - 2, h.y - 2, c.light);
    b.hline(h.x + 3, h.x + h.w - 1, h.y + 2, c.dark);
    if (lvl >= 2) b.rect(h.x + h.w - 4, h.y - 1, 2, 2, c.trim);
    if (lvl >= 3) { b.line(h.x + 2, h.y - 2, h.x - 1, h.y - 5, c.trim); b.set(h.x - 1, h.y - 6, c.gem); }
    if (lvl >= 5) b.hline(h.x + 4, h.x + 8, h.y - 3, c.gem);
  } else {
    // plate helm with visor
    b.rect(h.x - 1, h.y - 2, h.w + 2, 8, METAL.main);
    b.rect(h.x - 1, h.y + 6, 4, 5, METAL.dark);
    b.hline(h.x, h.x + h.w - 1, h.y - 2, METAL.light);
    b.rect(h.x + 5, h.y + 4, h.w - 5, 2, "#20202a"); // visor slit
    b.rect(h.x + 3, h.y - 2, 2, 8, lvl >= 1 ? c.main : METAL.dark); // crest band
    if (lvl >= 2) b.rect(h.x + 2, h.y - 5, 4, 3, c.light); // plume
    if (lvl >= 4) {
      // wings
      b.line(h.x - 1, h.y, h.x - 5, h.y - 4, c.trim);
      b.line(h.x - 1, h.y + 1, h.x - 6, h.y - 2, c.trim);
    }
    if (lvl >= 3) b.set(h.x + 9, h.y, c.gem);
  }
}

// ───────────────────────────── Weapons ─────────────────────────────

function drawWeapon(b: PixBuf, p: Pose, pose: PoseName, cls: ClassId, tier: Tier) {
  const c = TIER_PAL[tier];
  const lvl = TIER_LEVEL[tier];
  const { x, y } = p.front;
  const wood = lvl >= 3 ? c.dark : "#6b4426";
  const blade = lvl === 0 ? "#b4bccb" : lvl >= 4 ? c.light : "#dfe6f0";
  switch (cls) {
    case "wizard": {
      stroke(b, x, y, p.angle, -8, 14, 0.6, wood);
      const tip = along(x, y, p.angle, 15);
      const r = 1 + Math.min(2, Math.floor(lvl / 2));
      b.ellipse(tip.x, tip.y, r + 1, r + 1, c.dark);
      b.ellipse(tip.x, tip.y, r, r, c.gem);
      b.set(tip.x - 1, tip.y - 1, "#ffffff");
      if (lvl >= 4) {
        const l = along(x, y, p.angle, 13, 3), rr = along(x, y, p.angle, 13, -3);
        b.line(tip.x, tip.y, l.x, l.y, c.trim);
        b.line(tip.x, tip.y, rr.x, rr.y, c.trim);
      }
      break;
    }
    case "rogue": {
      for (const [hx, hy, a] of [[x, y, p.angle + 15], [p.back.x, p.back.y, p.angle + 35]] as const) {
        stroke(b, hx, hy, a, -2, 0, 0.6, "#3a2614");
        stroke(b, hx, hy, a, 1, 7 + Math.min(2, lvl), 0.6, blade);
        const g = along(hx, hy, a, 1);
        stroke(b, g.x, g.y, a + 90, -2, 2, 0.4, c.trim);
        if (lvl >= 3) { const t = along(hx, hy, a, 5); b.set(t.x, t.y, c.gem); }
      }
      break;
    }
    case "warrior": {
      // shield on the back arm
      const sx = p.back.x - 3, sy = p.back.y - 5;
      const shieldW = 7 + (lvl >= 3 ? 1 : 0);
      b.rect(sx, sy, shieldW, 10, lvl === 0 ? "#7a5a3a" : c.main);
      b.rect(sx, sy, shieldW, 1, METAL.light);
      b.rect(sx, sy + 9, shieldW, 1, METAL.dark);
      b.vline(sx, sy, sy + 9, METAL.main);
      b.vline(sx + shieldW - 1, sy, sy + 9, METAL.dark);
      b.rect(sx + 3, sy + 3, 2, 4, lvl >= 2 ? c.trim : METAL.main);
      if (lvl >= 4) b.set(sx + 3, sy + 2, c.gem);
      // sword
      stroke(b, x, y, p.angle, -3, -1, 0.6, "#3a2614");
      stroke(b, x, y, p.angle, 1, 13 + Math.min(3, lvl), 0.9, blade);
      stroke(b, x, y, p.angle, 2, 12 + Math.min(3, lvl), 0.2, lvl >= 2 ? c.light : "#ffffff");
      const g = along(x, y, p.angle, 0.5);
      stroke(b, g.x, g.y, p.angle + 90, -3, 3, 0.6, lvl >= 1 ? c.trim : METAL.dark);
      const pm = along(x, y, p.angle, -3.5);
      b.rect(pm.x - 1, pm.y - 1, 2, 2, c.gem);
      break;
    }
    case "shaman": {
      stroke(b, x, y, p.angle, -4, 11, 0.6, wood);
      const head = along(x, y, p.angle, 12);
      b.rect(head.x - 3, head.y - 3, 6, 6, lvl >= 2 ? c.main : "#8a6a4a");
      b.rect(head.x - 2, head.y - 1, 1, 1, "#140d08");
      b.rect(head.x + 1, head.y - 1, 1, 1, "#140d08");
      b.hline(head.x - 2, head.x + 1, head.y + 1, c.trim);
      if (lvl >= 1) {
        const f = along(x, y, p.angle, 9, 3);
        b.line(f.x, f.y, f.x - 2, f.y + 4, c.gem);
      }
      if (lvl >= 3) { const f2 = along(x, y, p.angle, 9, -3); b.line(f2.x, f2.y, f2.x + 2, f2.y + 4, c.light); }
      if (lvl >= 5) { b.set(head.x, head.y - 4, "#ffffff"); b.set(head.x - 1, head.y - 5, c.gem); }
      break;
    }
    case "hunter": {
      const drawn = pose === "attack0" || pose === "attack1";
      const aim = pose === "hurt" ? -40 : pose.startsWith("cast") ? -20 : 0;
      const half = 9 + Math.min(2, lvl);
      const pts: { x: number; y: number }[] = [];
      for (let i = -half; i <= half; i++) {
        const bend = 3.5 * (1 - (i / half) ** 2);
        pts.push(along(x, y, aim + 90, i, -bend + 2));
      }
      for (let i = 1; i < pts.length; i++) b.line(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, i % 4 === 0 && lvl >= 2 ? c.trim : wood);
      const top = pts[0], bottom = pts[pts.length - 1];
      const nock = drawn ? along(x, y, aim, -5) : along(x, y, aim, 2);
      b.line(top.x, top.y, nock.x, nock.y, "#e8e0d0");
      b.line(bottom.x, bottom.y, nock.x, nock.y, "#e8e0d0");
      if (drawn) {
        stroke(b, nock.x, nock.y, aim, 0, 14, 0.2, "#c9a26b");
        const head = along(nock.x, nock.y, aim, 14);
        b.rect(head.x, head.y - 1, 2, 3, METAL.main);
      }
      if (lvl >= 3) b.set(x + 2, y, c.gem);
      break;
    }
  }
}

function drawAmulet(b: PixBuf, p: Pose, tier: Tier) {
  const s = skeleton(p);
  const c = TIER_PAL[tier];
  const lvl = TIER_LEVEL[tier];
  const cx = s.torso.x + 6, cy = s.torso.y + 3;
  b.line(cx - 3, s.torso.y, cx, cy - 1, "#c99a3b");
  b.line(cx + 2, s.torso.y, cx, cy - 1, "#c99a3b");
  if (lvl >= 4) {
    // glow aura
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.hypot(dx, dy);
        if (d > 2.5 && d <= 4.2) b.set(cx + dx, cy + 1 + dy, [...hexRgb(c.gem), Math.round(110 - d * 18)] as [number, number, number, number]);
      }
  }
  b.rect(cx - 1, cy, 3, 3, c.dark);
  b.set(cx, cy + 1, c.gem);
  if (lvl >= 2) b.set(cx, cy, c.light);
  if (lvl >= 3) b.set(cx, cy + 3, c.gem);
}

function hexRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// ───────────────────────────── Build ─────────────────────────────

export function buildHeroSprites(): Record<string, PixBuf> {
  const out: Record<string, PixBuf> = {};
  for (const bt of [0, 1]) out[`hero/body-${bt}.png`] = sheet((b, p) => drawBody(b, p, bt));
  for (let f = 0; f < 6; f++)
    out[`hero/face-${f}.png`] = sheet(() => {}, { outline: false, rows: 2, rowDraw: (b, p, _pose, row) => drawFace(b, p, f, row === 1) });
  for (let h = 0; h < 10; h++) out[`hero/hair-${h}.png`] = sheet((b, p) => drawHair(b, p, h));
  for (const fam of ["cloth", "leather", "plate"] as ArmorFamily[])
    for (const tier of TIERS) {
      out[`hero/chest-${fam}-${tier}.png`] = sheet((b, p) => drawChest(b, p, fam, tier));
      out[`hero/pants-${fam}-${tier}.png`] = sheet((b, p) => drawPants(b, p, fam, tier));
      out[`hero/helmet-${fam}-${tier}.png`] = sheet((b, p) => drawHelmet(b, p, fam, tier));
    }
  for (const cls of ["wizard", "rogue", "warrior", "shaman", "hunter"] as ClassId[])
    for (const tier of TIERS) out[`hero/weapon-${cls}-${tier}.png`] = sheet((b, p, pose) => drawWeapon(b, p, pose, cls, tier));
  for (const tier of TIERS) out[`hero/amulet-${tier}.png`] = sheet((b, p) => drawAmulet(b, p, tier), { outline: false });
  return out;
}
