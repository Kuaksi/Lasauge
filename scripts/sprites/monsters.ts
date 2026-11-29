/**
 * Monster + boss sprites (top-down 3/4 view, facing left toward the hero), and arena floor tiles.
 * Monsters: 48×48 frames, bosses: 128×128 frames. 4 frames per sheet: idle0, idle1, attack, hurt.
 */
import { PixBuf, artRng } from "../../src/lib/sprites/pixbuf";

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
  blob(b, cx + 2, base - 14 + bob, 14, 8, p.main, 2.4); // body
  b.hline(cx - 8, cx + 12, base - 20 + bob, p.light);
  for (const [lx, d] of [[cx - 8, p.dark], [cx - 2, p.main], [cx + 8, p.dark], [cx + 13, p.main]] as const) b.rect(lx, base - 8, 3, 7, d);
  blob(b, cx - 14 + lunge, base - 20 + bob, 7, 6, p.main, 2.2); // head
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
    const w = 10 + Math.floor(y / 2);
    b.hline(cx - w, cx + w, base - 64 + y, y % 9 === 0 ? p.dark : p.main);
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
};

export const MONSTER_SIZES: Record<string, number> = Object.fromEntries(Object.entries(SPRITES).map(([k, v]) => [k, v.size]));

function monsterSheet(def: (typeof SPRITES)[string]): PixBuf {
  const S = def.size;
  const out = new PixBuf(S * 4, S);
  for (let f = 0; f < 4; f++) {
    const fr = new PixBuf(S, S);
    def.draw(fr, f, def.pal, S);
    // keep the shadow out of the outline: outline only opaque-ish pixels
    fr.outline(OUT);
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
  for (const [id, def] of Object.entries(SPRITES)) out[`monsters/${id}.png`] = monsterSheet(def);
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
