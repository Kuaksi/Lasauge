/**
 * Monster + boss sprites (top-down 3/4 view, facing left toward the hero), and arena floor tiles.
 * Monsters: 48×48 frames, bosses: 128×128 frames. 4 frames per sheet: idle0, idle1, attack, hurt.
 */
import fs from "node:fs";
import path from "node:path";
import { PixBuf, artRng } from "../../src/lib/sprites/pixbuf";
import { renderSheet, validateSprite } from "./pixelart/render";
import type { MatrixSprite } from "./pixelart/types";

/** Sizes of hand-authored sprites (filled during the build). */
export const HAND_SIZES: Record<string, number> = {};

const OUT = "#120a10";
type Pal = { main: string; light: string; dark: string; accent: string; eye: string };

function blob(b: PixBuf, cx: number, cy: number, rx: number, ry: number, c: string, pow = 2.2) {
  for (let y = -ry; y <= ry; y++)
    for (let x = -rx; x <= rx; x++)
      if (Math.pow(Math.abs(x) / (rx + 0.4), pow) + Math.pow(Math.abs(y) / (ry + 0.4), pow) <= 1) b.set(cx + x, cy + y, c);
}
/** Shadows are drawn by the renderer (so outlines don't wrap them); kept as a no-op hook. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function shadowT(..._args: unknown[]) {}

type Drawer = (b: PixBuf, f: number, pal: Pal, size: number) => void;

const slime: Drawer = (b, f, p, S) => {
  const cx = S / 2, base = S - 6;
  const squash = f === 1 ? 1 : f === 2 ? -2 : 0;
  shadowT(b, cx, base, S * 0.36);
  const rx = Math.round(S * 0.32) + squash, ry = Math.round(S * 0.26) - squash;
  blob(b, cx, base - ry, rx, ry, p.main, 2);
  blob(b, cx - rx / 3, base - ry * 1.5, rx / 3, ry / 4, p.light, 2);
  blob(b, cx - rx / 2.4, base - ry * 1.6, Math.max(1, rx / 9), Math.max(1, ry / 9), "#ffffff", 2); // wet specular glint
  b.set(cx + rx * 0.55, base - ry * 1.2, "#ffffff");
  for (const dx of [-0.35, 0.05]) {
    const ex = cx + rx * dx, ey = base - ry * 1.1;
    blob(b, ex, ey, Math.max(1, S / 28), Math.max(2, S / 18), "#ffffff", 2);
    b.set(ex - 1, ey, p.eye);
  }
  b.hline(cx - rx * 0.4, cx - rx * 0.05, base - ry * 0.55, p.dark);
  if (S > 64) {
    // crown
    const cyc = base - ry * 2 - 2;
    b.rect(cx - 14, cyc - 6, 28, 8, "#f2c94c");
    for (let i = 0; i < 5; i++) b.rect(cx - 14 + i * 6, cyc - 14 + (i % 2) * 4, 4, 9 - (i % 2) * 4, "#f2c94c");
    for (let i = 0; i < 3; i++) b.rect(cx - 9 + i * 8, cyc - 3, 3, 3, ["#ff4d5e", "#3f9bff", "#3fd35c"][i]);
  }
  if (f === 3) for (let i = 0; i < 6; i++) b.set(cx + rx + 2, base - ry - 6 + i * 3, "#ffffff");
};

const beast: Drawer = (b, f, p, S) => {
  const cx = S / 2, base = S - 6;
  const lunge = f === 2 ? -5 : 0, bob = f === 1 ? 1 : 0;
  shadowT(b, cx, base, S * 0.36);
  const crouch = f === 0 || f === 1 ? 2 : 0; // weight forward
  blob(b, cx + 2, base - 14 + bob + crouch / 2, 14, 8, p.main, 2.4); // body
  blob(b, cx + 3, base - 9 + bob, 11, 3, p.dark, 2); // darker belly
  b.hline(cx - 8, cx + 12, base - 20 + bob, p.light);
  for (const [lx, d] of [[cx - 8, p.dark], [cx - 2, p.main], [cx + 8, p.dark], [cx + 13, p.main]] as const) b.rect(lx, base - 8, 3, 7, d);
  // glowing veins along the flank
  b.line(cx - 6, base - 16 + bob, cx + 4, base - 13 + bob, p.accent);
  b.line(cx + 4, base - 13 + bob, cx + 12, base - 17 + bob, p.accent);
  b.line(cx + 2, base - 18 + bob, cx + 6, base - 21 + bob, p.accent);
  blob(b, cx - 14 + lunge, base - 20 + bob + crouch, 7, 6, p.main, 2.2); // head (lowered when crouching)
  b.rect(cx - 22 + lunge, base - 18 + bob, 6, 4, p.light); // snout
  b.set(cx - 23 + lunge, base - 18 + bob, OUT);
  b.rect(cx - 15 + lunge, base - 22 + bob, 2, 2, p.eye);
  b.line(cx - 12 + lunge, base - 26 + bob, cx - 10 + lunge, base - 31 + bob, p.dark); // ears
  b.line(cx - 16 + lunge, base - 26 + bob, cx - 15 + lunge, base - 31 + bob, p.dark);
  b.line(cx + 16, base - 16 + bob, cx + 22, base - 22 - bob, p.dark); // tail
  if (f === 2) for (let i = 0; i < 4; i++) b.set(cx - 24 + lunge - i, base - 16 + i * 2, "#ffffff");
};

const flyer: Drawer = (b, f, p, S) => {
  const cx = S / 2, cy = S / 2 - 4 + (f === 1 ? -2 : 0);
  shadowT(b, cx, S - 5, S * 0.22);
  const flap = f % 2 ? 6 : -2;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) b.line(cx + side * 4, cy, cx + side * (8 + i), cy - 8 + flap + Math.abs(i - 6) / 2, i % 3 ? p.dark : p.light);
  }
  blob(b, cx, cy, 7, 8, p.main, 2);
  blob(b, cx - 2, cy - 3, 3, 2, p.light, 2);
  b.rect(cx - 4, cy - 2, 2, 2, p.eye);
  b.rect(cx + 1, cy - 2, 2, 2, p.eye);
  b.hline(cx - 2, cx + 1, cy + 3, p.accent);
  if (f === 2) b.line(cx - 6, cy + 4, cx - 14, cy + 10, p.accent);
};

const golem: Drawer = (b, f, p, S) => {
  const cx = S / 2, base = S - 5;
  const big = S > 64 ? 2.6 : 1;
  const k = (n: number) => Math.round(n * big);
  shadowT(b, cx, base, S * 0.38);
  const lift = f === 2 ? k(-6) : 0, bob = f === 1 ? 1 : 0;
  b.rect(cx - k(10), base - k(12), k(8), k(12), p.dark); // legs
  b.rect(cx + k(2), base - k(12), k(8), k(12), p.dark);
  blob(b, cx, base - k(24) + bob, k(15), k(13), p.main, 3); // torso
  b.hline(cx - k(13), cx + k(12), base - k(35) + bob, p.light);
  for (let i = 0; i < 6 * big; i++) b.set(cx - k(10) + ((i * 7) % k(20)), base - k(28) + ((i * 5) % k(10)) + bob, p.dark); // cracks
  blob(b, cx - k(2), base - k(40) + bob, k(7), k(6), p.main, 2.6); // head
  b.rect(cx - k(6), base - k(42) + bob, k(3), k(2), p.eye);
  b.rect(cx, base - k(42) + bob, k(3), k(2), p.eye);
  blob(b, cx - k(17), base - k(22) + bob + lift, k(5), k(9), p.dark, 2.4); // arms
  blob(b, cx + k(17), base - k(22) + bob, k(5), k(9), p.dark, 2.4);
  blob(b, cx - k(19), base - k(12) + bob + lift, k(6), k(5), p.main, 2.4); // fists forward
  blob(b, cx + k(15), base - k(12) + bob, k(5), k(4), p.main, 2.4);
  blob(b, cx - k(13), base - k(33) + bob, k(6), k(4), p.light, 2.4); // rocky shoulders
  blob(b, cx + k(12), base - k(33) + bob, k(6), k(4), p.light, 2.4);
  if (S > 64) for (let i = 0; i < 9; i++) b.set(cx - 30 + i * 7, base - 72 + (i % 3) * 4, p.accent); // moss / glitch
};

const humanoid: Drawer = (b, f, p, S) => {
  const cx = S / 2, base = S - 5;
  const big = S > 64 ? 2.4 : 1;
  const k = (n: number) => Math.round(n * big);
  shadowT(b, cx, base, S * 0.3);
  const bob = f === 1 ? 1 : 0;
  b.rect(cx - k(5), base - k(12), k(4), k(12), p.dark);
  b.rect(cx + k(1), base - k(12), k(4), k(12), p.dark);
  b.rect(cx - k(7), base - k(26) + bob, k(14), k(15), p.main); // torso
  b.hline(cx - k(7), cx + k(6), base - k(26) + bob, p.light);
  b.rect(cx - k(2), base - k(24) + bob, k(4), k(12), p.accent); // tabard / ribs
  blob(b, cx, base - k(32) + bob, k(6), k(6), p.light, 2.4); // head
  b.rect(cx - k(4), base - k(33) + bob, k(2), k(2), p.eye);
  b.rect(cx + k(1), base - k(33) + bob, k(2), k(2), p.eye);
  // weapon arm
  const ang = f === 2 ? -0.2 : -1.2;
  const hx = cx - k(9), hy = base - k(20) + bob;
  for (let t = 0; t < k(18); t++) for (let w = -k(1); w <= k(1); w++) b.set(hx + Math.cos(Math.PI + ang) * t, hy + Math.sin(Math.PI + ang) * t + w, t > k(3) ? "#dfe6f0" : "#5e3a20");
  if (S > 64) {
    // champion/dread: horns + cape
    b.line(cx - k(5), base - k(37), cx - k(9), base - k(44), p.accent);
    b.line(cx + k(5), base - k(37), cx + k(9), base - k(44), p.accent);
    for (let y = 0; y < k(24); y++) b.hline(cx + k(7), cx + k(9) + Math.floor(y / 3), base - k(26) + y, p.dark);
  }
};

/** The Lag Wyrm: a giant spiked dragon-beast in dark grays with glowing orange/red. */
const wyrm: Drawer = (b, f, p, S) => {
  const cx = S / 2 + 16, base = S - 8;
  const rnd = artRng(42);
  shadowT(b, cx, base, S * 0.42);
  const bob = f === 1 ? 2 : 0;
  const open = f === 2 ? 8 : 0;
  // tail
  for (let i = 0; i < 18; i++) blob(b, cx + 30 + i * 1.1, base - 18 - Math.sin(i / 6) * 8 - i * 0.4, Math.max(2, 9 - i / 4), Math.max(2, 7 - i / 5), i % 4 === 0 ? p.dark : p.main, 2);
  // body
  blob(b, cx + 6, base - 34 + bob, 34, 24, p.main, 2.3);
  for (let i = 0; i < 9; i++) blob(b, cx - 16 + i * 6, base - 18 + bob, 3, 6, p.accent, 2); // glowing belly plates
  // spikes along the back
  for (let i = 0; i < 9; i++) {
    const sx = cx - 18 + i * 7, sy = base - 56 + bob + Math.abs(i - 4);
    for (let h = 0; h < 12; h++) b.hline(sx - Math.max(0, 3 - Math.floor(h / 3)), sx + Math.max(0, 3 - Math.floor(h / 3)), sy - h, h > 8 ? p.accent : p.dark);
  }
  // legs
  for (const lx of [cx - 18, cx + 22]) {
    b.rect(lx, base - 14, 12, 14, p.dark);
    for (let c = 0; c < 3; c++) b.rect(lx - 2 + c * 5, base - 2, 3, 3, "#e8e0d0");
  }
  // neck + head facing left
  for (let i = 0; i < 14; i++) blob(b, cx - 26 - i * 1.5, base - 46 + bob - i * 1.2, 10, 9, p.main, 2);
  const hx = cx - 50, hy = base - 64 + bob;
  blob(b, hx, hy, 17, 11, p.main, 2.4); // skull
  blob(b, hx - 14, hy + 4 + open / 2, 12, 5, p.dark, 2); // jaw
  b.rect(hx - 26, hy - 2, 12, 5, p.main); // snout
  for (let t = 0; t < 5; t++) b.set(hx - 24 + t * 3, hy + 3 + open / 2, "#ffffff"); // teeth
  blob(b, hx - 3, hy - 4, 3, 2, p.eye, 2); // glowing eye
  b.set(hx - 4, hy - 5, "#ffffff");
  for (const hrn of [0, 9]) for (let h = 0; h < 14; h++) b.set(hx + 4 + hrn + h * 0.7, hy - 9 - h, p.light); // horns
  if (f === 2) for (let i = 0; i < 40; i++) b.set(hx - 30 - rnd() * 24, hy + 2 + (rnd() - 0.5) * 16, rnd() < 0.5 ? p.accent : "#ffe08a"); // breath
  // glowing cracks
  for (let i = 0; i < 26; i++) b.set(cx - 20 + rnd() * 56, base - 50 + rnd() * 30 + bob, rnd() < 0.5 ? p.accent : p.eye);
};

/** Patch Note Lich: floating robed skeleton king with a glowing tome. */
const lich: Drawer = (b, f, p, S) => {
  const cx = S / 2, base = S - 10 + (f === 1 ? -2 : 0);
  shadowT(b, cx, S - 6, S * 0.3);
  for (let y = 0; y < 60; y++) {
    const w = 10 + Math.floor(y / 1.8);
    b.hline(cx - w, cx + w, base - 64 + y, y % 9 === 0 ? p.dark : p.main);
    for (const fold of [-0.55, -0.15, 0.3, 0.65]) b.set(cx + w * fold, base - 64 + y, y > 8 ? p.dark : p.main); // robe folds
    if (y > 20) b.set(cx + w * 0.42, base - 64 + y, p.light);
  }
  for (let i = 0; i < 8; i++) b.vline(cx - 34 + i * 10, base - 6, base - 2 + (i % 2) * 3, p.dark); // tattered hem
  blob(b, cx, base - 76, 14, 13, "#e8e0d0", 2.4); // skull
  b.rect(cx - 8, base - 79, 5, 5, p.eye);
  b.rect(cx + 3, base - 79, 5, 5, p.eye);
  b.rect(cx - 2, base - 71, 3, 3, OUT);
  for (let i = 0; i < 5; i++) b.vline(cx - 6 + i * 3, base - 67, base - 64, OUT);
  for (let i = 0; i < 7; i++) b.rect(cx - 16 + i * 5, base - 98 + (i % 2) * 4, 3, 10 - (i % 2) * 4, "#f2c94c"); // crown
  b.rect(cx - 17, base - 90, 35, 4, "#f2c94c");
  // glowing tome (patch notes)
  const tx = cx - 40, ty = base - 50 - (f === 2 ? 8 : 0);
  b.rect(tx, ty, 18, 14, p.accent);
  b.rect(tx + 2, ty + 2, 14, 10, "#fff7e6");
  for (let l = 0; l < 4; l++) b.hline(tx + 4, tx + 13, ty + 4 + l * 2, "#3a2614");
  for (let i = 0; i < 10; i++) b.set(tx - 4 + i * 3, ty - 6 - (i % 3) * 2, p.eye);
  // staff
  b.vline(cx + 34, base - 90, base - 10, "#3a2614");
  blob(b, cx + 34, base - 94, 5, 5, p.eye, 2);
};

const SPRITES: Record<string, { draw: Drawer; pal: Pal; size: number }> = {
  "slime-green": { draw: slime, size: 48, pal: { main: "#5fc84a", light: "#a6f08a", dark: "#2f7a2a", accent: "#2f7a2a", eye: "#140d08" } },
  "slime-king": { draw: slime, size: 128, pal: { main: "#3fb0a0", light: "#9ff0e0", dark: "#1f6a60", accent: "#1f6a60", eye: "#140d08" } },
  "beast-rat": { draw: beast, size: 48, pal: { main: "#8a7f8f", light: "#b8aebd", dark: "#4f4757", accent: "#ff9aa8", eye: "#ff4d5e" } },
  "beast-wolf": { draw: beast, size: 48, pal: { main: "#5c6fa8", light: "#9fb2ea", dark: "#2f3a66", accent: "#8fd3ff", eye: "#8fffea" } },
  "beast-mole": { draw: beast, size: 48, pal: { main: "#7a5a3a", light: "#a8845a", dark: "#4a321e", accent: "#ff9aa8", eye: "#140d08" } },
  "flyer-bee": { draw: flyer, size: 48, pal: { main: "#f2c94c", light: "#fff0a0", dark: "#3a2a14", accent: "#140d08", eye: "#140d08" } },
  "flyer-sprite": { draw: flyer, size: 48, pal: { main: "#b45cff", light: "#e0b0ff", dark: "#3fd3ff", accent: "#ff6fd8", eye: "#ffffff" } },
  "flyer-bat": { draw: flyer, size: 48, pal: { main: "#4a3a5e", light: "#7a6a90", dark: "#2a1e3a", accent: "#ff4d5e", eye: "#ffe066" } },
  "flyer-wraith": { draw: flyer, size: 48, pal: { main: "#9fb2c9", light: "#e6f0ff", dark: "#4a5a70", accent: "#6ff7ff", eye: "#6ff7ff" } },
  "golem-bark": { draw: golem, size: 48, pal: { main: "#7a5a3a", light: "#a8845a", dark: "#4a321e", accent: "#5fc84a", eye: "#ffe066" } },
  "golem-elder": { draw: golem, size: 128, pal: { main: "#5a4a3a", light: "#8a7a5a", dark: "#2e241a", accent: "#b45cff", eye: "#ff4dff" } },
  "golem-crab": { draw: golem, size: 48, pal: { main: "#5ac8e0", light: "#bff4ff", dark: "#2a6a80", accent: "#ffffff", eye: "#140d08" } },
  "golem-glitch": { draw: golem, size: 48, pal: { main: "#4a4a5e", light: "#7a7a90", dark: "#24243a", accent: "#ff4dff", eye: "#3fffb0" } },
  "humanoid-skeleton": { draw: humanoid, size: 48, pal: { main: "#d8d0bc", light: "#f6efe0", dark: "#8a8070", accent: "#5a5040", eye: "#ff4d5e" } },
  "humanoid-knight": { draw: humanoid, size: 48, pal: { main: "#7a8296", light: "#b4bccb", dark: "#3a4052", accent: "#9b2c2c", eye: "#ff8a3d" } },
  "humanoid-champion": { draw: humanoid, size: 128, pal: { main: "#5a5f70", light: "#9aa0b4", dark: "#2a2e3a", accent: "#ff4d5e", eye: "#ff4d5e" } },
  "humanoid-mage": { draw: humanoid, size: 48, pal: { main: "#4f2478", light: "#9e62e0", dark: "#2a1240", accent: "#f2c94c", eye: "#6ff7ff" } },
  "humanoid-dread": { draw: humanoid, size: 48, pal: { main: "#2a2433", light: "#5a5070", dark: "#140d18", accent: "#ff4d5e", eye: "#ff4d5e" } },
  "wyrm-lag": { draw: wyrm, size: 128, pal: { main: "#4a4650", light: "#8a8494", dark: "#2a2630", accent: "#ff8a1f", eye: "#ff3b2e" } },
  "lich-patch": { draw: lich, size: 128, pal: { main: "#3a2a5e", light: "#6a5a90", dark: "#1e1236", accent: "#3fd3ff", eye: "#3fffb0" } },
  // campaign creatures added in the 9-per-zone update (hand-authored in pixelart/monsters/<id>.ts; procedural fallback only)
  "beast-shroom": { draw: beast, size: 48, pal: { main: "#d04a3a", light: "#ff9a7a", dark: "#7a2a20", accent: "#f6efe0", eye: "#140d08" } },
  "beast-frog": { draw: beast, size: 48, pal: { main: "#5fb04a", light: "#a6e08a", dark: "#2f6a2a", accent: "#f2c94c", eye: "#140d08" } },
  "beast-snail": { draw: slime, size: 48, pal: { main: "#c89a5a", light: "#f0d090", dark: "#7a5a30", accent: "#8a5aa8", eye: "#140d08" } },
  "flyer-chicken": { draw: flyer, size: 48, pal: { main: "#f6efe0", light: "#ffffff", dark: "#b8a68f", accent: "#e83a3a", eye: "#140d08" } },
  "beast-boar": { draw: beast, size: 48, pal: { main: "#8a5a3a", light: "#b8845a", dark: "#4a2e1e", accent: "#f6efe0", eye: "#ff4d5e" } },
  "humanoid-scarecrow": { draw: humanoid, size: 48, pal: { main: "#c89a4a", light: "#f0d080", dark: "#7a5a2a", accent: "#5a8a3a", eye: "#ff8a1f" } },
  "beast-spider": { draw: beast, size: 48, pal: { main: "#3a2a4a", light: "#6a5a80", dark: "#1a1226", accent: "#3fffb0", eye: "#ff4d5e" } },
  "flyer-owl": { draw: flyer, size: 48, pal: { main: "#7a8a4a", light: "#b0c07a", dark: "#3e4a22", accent: "#f2c94c", eye: "#ffe066" } },
  "beast-fox": { draw: beast, size: 48, pal: { main: "#d8702a", light: "#f6a85a", dark: "#8a3a14", accent: "#f6efe0", eye: "#140d08" } },
  "humanoid-shroomshaman": { draw: humanoid, size: 48, pal: { main: "#8a4ad0", light: "#c08af0", dark: "#4a2478", accent: "#f6efe0", eye: "#6ff7ff" } },
  "beast-stag": { draw: beast, size: 48, pal: { main: "#4a8aa0", light: "#8fd3e8", dark: "#24485a", accent: "#ff4dff", eye: "#6ff7ff" } },
  "beast-serpent": { draw: wyrm, size: 48, pal: { main: "#3a8a3a", light: "#7ac87a", dark: "#1e4a1e", accent: "#d0402a", eye: "#ffe066" } },
  "beast-lavaslug": { draw: slime, size: 48, pal: { main: "#d8502a", light: "#ffa04a", dark: "#7a2414", accent: "#ffe066", eye: "#140d08" } },
  "beast-beetle": { draw: beast, size: 48, pal: { main: "#2a5a8a", light: "#5aa0d8", dark: "#142a4a", accent: "#6fffd8", eye: "#6fffd8" } },
  "flyer-imp": { draw: flyer, size: 48, pal: { main: "#c0302a", light: "#f06a4a", dark: "#601814", accent: "#ffb02e", eye: "#ffe066" } },
  "beast-scorpion": { draw: beast, size: 48, pal: { main: "#7a5ac8", light: "#b49af0", dark: "#3a2a6a", accent: "#ffffff", eye: "#ff4d5e" } },
  "humanoid-troll": { draw: humanoid, size: 48, pal: { main: "#5a7a6a", light: "#8ab09a", dark: "#2e4236", accent: "#a8845a", eye: "#ffe066" } },
  "golem-geode": { draw: golem, size: 48, pal: { main: "#6a5a8a", light: "#a89ac8", dark: "#34284a", accent: "#ff6fd8", eye: "#ffe066" } },
  "humanoid-zombie": { draw: humanoid, size: 48, pal: { main: "#7a9a6a", light: "#a8c898", dark: "#3e5234", accent: "#6a4a8a", eye: "#ffe066" } },
  "beast-bonehound": { draw: beast, size: 48, pal: { main: "#d8d0bc", light: "#f6efe0", dark: "#8a8070", accent: "#3a3040", eye: "#ff4d5e" } },
  "humanoid-mummy": { draw: humanoid, size: 48, pal: { main: "#d8c8a0", light: "#f6ecd0", dark: "#8a7a5a", accent: "#3a8a8a", eye: "#3fffb0" } },
  "flyer-gargoyle": { draw: flyer, size: 48, pal: { main: "#7a7a86", light: "#a8a8b4", dark: "#3a3a44", accent: "#5a5a66", eye: "#ff4d5e" } },
  "flyer-banshee": { draw: flyer, size: 48, pal: { main: "#a8c0e0", light: "#e6f0ff", dark: "#5a6a90", accent: "#b45cff", eye: "#6ff7ff" } },
  "golem-armor": { draw: golem, size: 48, pal: { main: "#5a5f70", light: "#9aa0b4", dark: "#2a2e3a", accent: "#b45cff", eye: "#b45cff" } },
  "humanoid-assassin": { draw: humanoid, size: 48, pal: { main: "#2a2433", light: "#5a5070", dark: "#140d18", accent: "#c0302a", eye: "#ff4d5e" } },
  "beast-hellhound": { draw: beast, size: 48, pal: { main: "#3a1e1e", light: "#7a3a2a", dark: "#1a0c0c", accent: "#ff8a1f", eye: "#ffe066" } },
  "flyer-voideye": { draw: flyer, size: 48, pal: { main: "#3a1e5a", light: "#7a4ab0", dark: "#1a0c2a", accent: "#ff4dff", eye: "#ffffff" } },
  "golem-clockwork": { draw: golem, size: 48, pal: { main: "#b08a3a", light: "#e8c070", dark: "#5a4214", accent: "#5ab0c8", eye: "#3fffb0" } },
  "flyer-fallen": { draw: flyer, size: 48, pal: { main: "#2a2a3a", light: "#5a5a7a", dark: "#141420", accent: "#f2c94c", eye: "#ff4d5e" } },
  "humanoid-minotaur": { draw: humanoid, size: 48, pal: { main: "#7a4a2a", light: "#a8704a", dark: "#3e2414", accent: "#d8d0bc", eye: "#ff4d5e" } },
  // weekly raid bosses (hand-authored 96x96 in pixelart/monsters/raid-*.ts; procedural fallback only)
  "raid-lagspike": { draw: humanoid, size: 128, pal: { main: "#4b5389", light: "#97a3d2", dark: "#2a2c55", accent: "#3cc3e6", eye: "#ff3f78" } },
  "raid-patchlich": { draw: lich, size: 128, pal: { main: "#dfc596", light: "#fcf1d0", dark: "#6b4a34", accent: "#22a65a", eye: "#7dff8c" } },
  "raid-mimic": { draw: golem, size: 128, pal: { main: "#8c4a27", light: "#c47d3e", dark: "#57291b", accent: "#e2a92e", eye: "#ffe14a" } },
  "raid-respawn": { draw: humanoid, size: 128, pal: { main: "#bcc3b8", light: "#f6f7ea", dark: "#727d90", accent: "#2f86ff", eye: "#8ee4ff" } },
  "raid-carnage": { draw: humanoid, size: 128, pal: { main: "#d01f2c", light: "#ff5b3f", dark: "#4c0822", accent: "#170812", eye: "#ffffff" } },
  // mono-eye mecha event raid bosses (hand-authored in pixelart/monsters/raid-*.ts; procedural fallback only)
  "raid-zaku": { draw: golem, size: 128, pal: { main: "#6f9a4a", light: "#94c068", dark: "#3f6136", accent: "#e0b23a", eye: "#ff4f8a" } },
  "raid-char-zaku": { draw: golem, size: 128, pal: { main: "#e0706a", light: "#f39a8e", dark: "#9a2a34", accent: "#f0c64a", eye: "#ff4f8a" } },
  "raid-gouf": { draw: golem, size: 128, pal: { main: "#4f78c8", light: "#7aa0e6", dark: "#253c7a", accent: "#ffc23a", eye: "#ff4f8a" } },
  "raid-dom": { draw: golem, size: 128, pal: { main: "#6a4a9a", light: "#8e72bc", dark: "#2c2638", accent: "#7ae0ff", eye: "#ff4f8a" } },
  "raid-gelgoog": { draw: golem, size: 128, pal: { main: "#d23a3e", light: "#ee6a62", dark: "#6e1a2a", accent: "#ff8ad8", eye: "#ff4f8a" } },
  "raid-acguy": { draw: golem, size: 128, pal: { main: "#b8875a", light: "#d8ab7a", dark: "#6e4a32", accent: "#e0b84a", eye: "#ff4f8a" } },
  "raid-zeong": { draw: golem, size: 128, pal: { main: "#c8323a", light: "#e66a62", dark: "#5a1626", accent: "#f0c64a", eye: "#ff4f8a" } },
  // pets (hand-authored in pixelart/monsters/pet-*.ts; procedural fallback only)
  "pet-venom": { draw: humanoid, size: 48, pal: { main: "#2a3152", light: "#4f6194", dark: "#0d0f1f", accent: "#e8487a", eye: "#ffffff" } },
};


// ───────────── Volume / texture / glow post-process (applied to every monster frame) ─────────────

const hexRgb = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/**
 * Turns flat fills into layered volumes: staircase gradient lit from the top-left, darker undersides,
 * rim light on top edges, inner lines where parts meet, speckled texture, and white-hot glowing details.
 */
function volumize(fr: PixBuf, pal: Pal, material: "slime" | "rock" | "fur" | "metal" | "cloth" | "scale") {
  const W = fr.width, H = fr.height;
  const glowSet = new Set([pal.eye, pal.accent].map((c) => hexRgb(c).join()));
  const src = new Uint8Array(fr.data);
  const op = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && src[(y * W + x) * 4 + 3] > 200;
  const rgb = (x: number, y: number): [number, number, number] => { const i = (y * W + x) * 4; return [src[i], src[i + 1], src[i + 2]]; };
  const luma = (c: number[]) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  const rnd = artRng(W * 31 + material.length);
  // vertical extents per column, horizontal per row
  const top = new Array(W).fill(-1), bot = new Array(W).fill(-1), left = new Array(H).fill(-1), right = new Array(H).fill(-1);
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (op(x, y)) { if (top[x] < 0) top[x] = y; bot[x] = y; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (op(x, y)) { if (left[y] < 0) left[y] = x; right[y] = x; }
  const glowPix: [number, number, number[]][] = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!op(x, y)) continue;
      const c = rgb(x, y);
      const i = (y * W + x) * 4;
      if (glowSet.has(c.join())) {
        // white-hot core, saturated edge
        const edge = !op(x - 1, y) || !op(x + 1, y) || !glowSet.has(rgb(Math.max(0, x - 1), y).join()) || !glowSet.has(rgb(Math.min(W - 1, x + 1), y).join());
        if (!edge) { fr.data[i] = Math.min(255, c[0] + 120); fr.data[i + 1] = Math.min(255, c[1] + 120); fr.data[i + 2] = Math.min(255, c[2] + 120); }
        glowPix.push([x, y, c]);
        continue;
      }
      if (c[0] > 235 && c[1] > 235 && c[2] > 235) continue; // keep pure highlights
      const t = bot[x] > top[x] ? (y - top[x]) / (bot[x] - top[x]) : 0.5;
      const u = right[y] > left[y] ? (x - left[y]) / (right[y] - left[y]) : 0.5;
      // staircase: quantize the light into 4 bands
      let f = 1.16 - 0.38 * t - 0.12 * u;
      f = Math.round(f * 8) / 8;
      if (!op(x, y - 1)) f += 0.22; // rim light on top edges
      if (!op(x, y + 1) || !op(x + 1, y)) f -= 0.1; // underside / far side
      // inner lines where differently colored parts meet
      for (const [nx, ny] of [[x + 1, y], [x, y + 1]]) if (op(nx, ny) && Math.abs(luma(rgb(nx, ny)) - luma(c)) > 55 && luma(c) < luma(rgb(nx, ny))) f -= 0.2;
      // material texture
      const r = rnd();
      if (material === "rock") f += r < 0.18 ? -0.16 : r > 0.9 ? 0.12 : 0;
      else if (material === "fur") f += (x + y * 2) % 5 === 0 ? -0.08 : 0;
      else if (material === "scale") f += (x % 4 === 0 && y % 3 === 0) ? 0.12 : (x + y) % 6 === 0 ? -0.08 : 0;
      else if (material === "metal") f += (x - y) % 9 === 0 && t < 0.6 ? 0.35 : 0; // specular streaks
      else if (material === "cloth") f += (x + y) % 2 === 0 && t > 0.6 ? -0.06 : 0; // dithered folds
      else if (material === "slime") f += t < 0.3 && u < 0.4 ? 0.1 : 0;
      fr.data[i] = Math.max(0, Math.min(255, Math.round(c[0] * f)));
      fr.data[i + 1] = Math.max(0, Math.min(255, Math.round(c[1] * f)));
      fr.data[i + 2] = Math.max(0, Math.min(255, Math.round(c[2] * f * (f < 0.9 ? 1.06 : 1)))); // cool shadows
    }
  return glowPix;
}

/** Soft halo around glowing pixels plus a few 1-px magic sparkles (drawn after the outline). */
function glowHalo(fr: PixBuf, glowPix: [number, number, number[]][], sparkles: number, seed: number) {
  const rnd = artRng(seed);
  for (const [x, y, c] of glowPix)
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= fr.width || ny >= fr.height || fr.isSet(nx, ny)) continue;
        fr.set(nx, ny, [c[0], c[1], c[2], Math.round(110 - Math.hypot(dx, dy) * 35)]);
      }
  for (let i = 0; i < sparkles; i++) {
    const x = Math.floor(rnd() * fr.width), y = Math.floor(rnd() * fr.height * 0.8);
    if (fr.isSet(x, y)) continue;
    fr.set(x, y, rnd() < 0.5 ? "#ffffff" : "#fff3b0");
  }
}

const MATERIAL: Record<string, "slime" | "rock" | "fur" | "metal" | "cloth" | "scale"> = {
  slime: "slime", beast: "fur", flyer: "fur", golem: "rock", humanoid: "metal", wyrm: "scale", lich: "cloth",
};
const MAGIC = /sprite|mage|lich|elder|wraith|glitch/;

export const MONSTER_SIZES: Record<string, number> = Object.fromEntries(Object.entries(SPRITES).map(([k, v]) => [k, v.size]));

function monsterSheet(id: string, def: (typeof SPRITES)[string]): PixBuf {
  const S = def.size;
  const out = new PixBuf(S * 4, S);
  for (let f = 0; f < 4; f++) {
    const fr = new PixBuf(S, S);
    def.draw(fr, f, def.pal, S);
    const material = id.startsWith("humanoid-skeleton") ? "rock" : MATERIAL[id.split("-")[0]] ?? "fur";
    const glowPix = volumize(fr, def.pal, material);
    fr.outline(OUT);
    glowHalo(fr, glowPix, MAGIC.test(id) ? (S > 64 ? 26 : 8) : S > 64 ? 6 : 0, f * 97 + S);
    if (f === 3) for (let i = 0; i < fr.data.length; i += 4) if (fr.data[i + 3] > 100) { fr.data[i] = Math.min(255, fr.data[i] + 90); fr.data[i + 1] = Math.min(255, fr.data[i + 1] + 60); fr.data[i + 2] = Math.min(255, fr.data[i + 2] + 60); }
    out.blit(fr, f * S, 0);
  }
  return out;
}

/** 32×32 stone floor tiles: 4 variants per zone in one 128×32 sheet, plus a 32×48 wall/arch prop sheet. */
const ZONE_FLOORS: Record<string, { stone: string[]; grout: string; accent: string }> = {
  plains: { stone: ["#9a9a7e", "#a8a88a", "#8c8c72"], grout: "#6e6e58", accent: "#6fae4a" },
  forest: { stone: ["#7e8a78", "#8c9884", "#6e7a68"], grout: "#4e5a48", accent: "#b45cff" },
  caverns: { stone: ["#6e7286", "#7c8096", "#606478"], grout: "#44485a", accent: "#5ac8e0" },
  ruins: { stone: ["#9a8e7e", "#a89c8a", "#8c8070"], grout: "#665a4c", accent: "#8a8070" },
  citadel: { stone: ["#7e7690", "#8c84a0", "#6e6680"], grout: "#4c4460", accent: "#ff4d5e" },
};

function floorSheet(zone: string): PixBuf {
  const z = ZONE_FLOORS[zone];
  const out = new PixBuf(128, 32);
  for (let v = 0; v < 4; v++) {
    const rnd = artRng(100 + v * 7 + zone.length);
    const ox = v * 32;
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 32; x++) {
        const row = Math.floor(y / 8);
        const shift = row % 2 ? 8 : 0;
        const edgeX = (x + shift) % 16 === 0;
        const edgeY = y % 8 === 0;
        let c = z.stone[(Math.floor((x + shift) / 16) + row + v) % 3];
        if (rnd() < 0.08) c = z.stone[(v + 1) % 3];
        out.set(ox + x, y, edgeX || edgeY ? z.grout : c);
      }
    if (v === 3) for (let i = 0; i < 8; i++) out.set(ox + 4 + Math.floor(rnd() * 24), 4 + Math.floor(rnd() * 24), z.accent); // moss / crystal / glitch
    if (v === 2) { out.line(ox + 5, 6, ox + 12, 14, z.grout); out.line(ox + 12, 14, ox + 10, 22, z.grout); } // crack
  }
  return out;
}

function propsSheet(zone: string): PixBuf {
  const z = ZONE_FLOORS[zone];
  const out = new PixBuf(96, 48);
  // wall segment
  for (let y = 8; y < 48; y++) for (let x = 0; x < 32; x++) out.set(x, y, (y % 8 === 0 || (x + (Math.floor(y / 8) % 2) * 8) % 16 === 0) ? z.grout : z.stone[(x + y) % 2]);
  out.rect(0, 4, 32, 5, z.stone[1]);
  out.hline(0, 31, 4, "#ffffff");
  // arch
  for (let y = 0; y < 48; y++) for (let x = 32; x < 64; x++) {
    const inside = Math.hypot(x - 48, y - 22) < 11 || (y > 22 && x > 37 && x < 59);
    if (!inside) out.set(x, y, (y % 8 === 0 || x % 16 === 0) ? z.grout : z.stone[(x + y) % 3]);
  }
  // debris / rocks / pillar stump
  const rnd = artRng(zone.length * 13);
  for (let i = 0; i < 6; i++) blob(out, 70 + rnd() * 20, 30 + rnd() * 14, 2 + rnd() * 4, 2 + rnd() * 3, z.stone[i % 3], 2);
  out.rect(72, 12, 12, 18, z.stone[0]);
  out.hline(72, 83, 12, "#ffffff");
  out.outline(OUT);
  return out;
}

/** Soft additive-blend particle/glow textures. */
function glow(size: number, r: number, g: number, bl: number): PixBuf {
  const out = new PixBuf(size, size);
  const c = size / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / c;
    if (d <= 1) out.set(x, y, [r, g, bl, Math.round(255 * Math.pow(1 - d, 1.6))]);
  }
  return out;
}

export function buildMonsterSprites(): Record<string, PixBuf> {
  const out: Record<string, PixBuf> = {};
  for (const [id, def] of Object.entries(SPRITES)) {
    // Prefer the hand-authored pixel-art matrix when one exists.
    const file = path.join(__dirname, "pixelart", "monsters", `${id}.ts`);
    if (fs.existsSync(file)) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { sprite } = require(file) as { sprite: MatrixSprite };
      const errs = validateSprite(sprite);
      if (errs.length) throw new Error(errs.slice(0, 10).join("\n"));
      out[`monsters/${id}.png`] = renderSheet(sprite);
      HAND_SIZES[id] = sprite.size;
    } else out[`monsters/${id}.png`] = monsterSheet(id, def);
  }
  for (const zone of Object.keys(ZONE_FLOORS)) {
    out[`arena/floor-${zone}.png`] = floorSheet(zone);
    out[`arena/props-${zone}.png`] = propsSheet(zone);
  }
  out["fx/glow.png"] = glow(32, 255, 255, 255);
  out["fx/spark.png"] = glow(8, 255, 255, 255);
  const px = new PixBuf(4, 4);
  px.rect(0, 0, 4, 4, "#ffffff");
  out["fx/pixel.png"] = px;
  return out;
}
