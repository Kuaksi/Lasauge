/** 16×16 item icons per slot × variant × tier, plus app icons. */
import type { ArmorFamily, ClassId } from "../../src/lib/character/classes";
import { TIERS, type Tier } from "../../src/lib/game/config";
import { PixBuf } from "../../src/lib/sprites/pixbuf";

const P: Record<Tier, { main: string; light: string; dark: string; gem: string }> = {
  common: { main: "#8a7f6e", light: "#b0a590", dark: "#5e5648", gem: "#c9c3b6" },
  uncommon: { main: "#4f8a3c", light: "#7fc062", dark: "#335c27", gem: "#8fff7a" },
  rare: { main: "#3a64b8", light: "#6d9be8", dark: "#243f78", gem: "#8fd3ff" },
  epic: { main: "#7a3db8", light: "#a872e8", dark: "#4f2478", gem: "#e0a8ff" },
  legendary: { main: "#d9731f", light: "#ffae5c", dark: "#8f4512", gem: "#fff3b0" },
  mythic: { main: "#b81f3a", light: "#ff5c6e", dark: "#6e0f22", gem: "#6ff7ff" },
  lasauge: { main: "#ffc21a", light: "#fff27a", dark: "#c27a00", gem: "#ff5cf0" },
};
const STEEL = { l: "#eef2f8", m: "#b4bccb", d: "#6c7384" };
const WOOD = { l: "#a8743f", m: "#7a4c2a", d: "#4a2e1a" };
const OUT = "#140d08";

type Draw = (b: PixBuf, c: (typeof P)[Tier], lvl: number) => void;

const weapon: Record<ClassId, Draw> = {
  wizard: (b, c, l) => { b.line(3, 13, 11, 5, WOOD.m); b.line(4, 13, 12, 5, WOOD.d); b.ellipse(12, 4, 2, 2, c.gem); b.set(11, 3, "#fff"); if (l >= 4) { b.set(14, 2, c.light); b.set(9, 1, c.light); } },
  rogue: (b, c) => { for (const o of [0, 5]) { b.line(2 + o, 12, 7 + o, 3, STEEL.m); b.line(3 + o, 12, 8 + o, 3, STEEL.l); b.rect(1 + o, 12, 3, 2, c.main); } },
  warrior: (b, c, l) => { b.line(3, 12, 12, 3, STEEL.l); b.line(4, 12, 13, 3, STEEL.m); b.line(2, 10, 6, 14, l ? c.main : STEEL.d); b.rect(1, 13, 2, 2, c.gem); },
  shaman: (b, c) => { b.line(3, 13, 9, 7, WOOD.m); b.rect(8, 2, 6, 6, c.main); b.set(10, 4, OUT); b.set(12, 4, OUT); b.hline(9, 12, 6, c.light); b.line(14, 6, 15, 10, c.gem); },
  hunter: (b, c) => { for (let y = 2; y <= 13; y++) b.set(5 + Math.round(3.5 * Math.sin(((y - 2) / 11) * Math.PI)), y, y % 4 ? WOOD.m : c.main); b.vline(5, 2, 13, "#e8e0d0"); b.line(2, 8, 13, 8, "#c9a26b"); b.set(13, 7, STEEL.m); b.set(13, 9, STEEL.m); },
};
const offhand: Record<ClassId, Draw> = {
  wizard: (b, c) => { b.rect(3, 3, 10, 11, c.main); b.rect(4, 4, 8, 9, c.dark); b.vline(3, 3, 13, c.light); b.rect(6, 6, 4, 4, c.gem); },
  rogue: (b, c) => { b.line(4, 12, 11, 3, STEEL.l); b.line(3, 11, 7, 14, c.main); b.set(2, 14, c.gem); },
  warrior: (b, c, l) => { b.rect(3, 2, 10, 9, l ? c.main : WOOD.m); b.rect(4, 11, 8, 2, l ? c.main : WOOD.m); b.rect(6, 13, 4, 1, l ? c.main : WOOD.m); b.hline(3, 12, 2, STEEL.l); b.vline(8, 3, 12, STEEL.m); b.hline(4, 11, 6, STEEL.m); b.set(8, 6, c.gem); },
  shaman: (b, c) => { b.ellipse(8, 8, 5, 5, c.main); b.ellipse(8, 8, 3, 3, c.gem); b.set(6, 6, "#fff"); },
  hunter: (b, c) => { b.rect(5, 3, 6, 11, WOOD.m); b.vline(5, 3, 13, WOOD.d); for (const x of [6, 8, 10]) { b.vline(x, 1, 3, "#c9a26b"); b.set(x, 0, c.gem); } b.hline(5, 10, 8, c.main); },
};
const armor: Record<string, Record<ArmorFamily, Draw>> = {
  helmet: {
    cloth: (b, c) => { b.hline(1, 14, 12, c.dark); b.hline(2, 13, 13, c.dark); for (let i = 0; i < 9; i++) b.hline(4 + Math.floor(i / 3), 11 - Math.floor(i / 2), 11 - i, c.main); b.set(9, 2, c.gem); },
    leather: (b, c) => { b.ellipse(8, 8, 6, 5, c.main); b.rect(2, 8, 12, 5, c.main); b.rect(5, 8, 7, 5, OUT); b.hline(3, 12, 4, c.light); },
    plate: (b, c, l) => { b.rect(3, 3, 10, 10, STEEL.m); b.hline(3, 12, 3, STEEL.l); b.rect(5, 7, 8, 2, OUT); b.rect(7, 1, 2, 4, l ? c.main : STEEL.d); b.vline(3, 3, 12, STEEL.d); },
  },
  chest: {
    cloth: (b, c) => { b.rect(4, 2, 8, 12, c.main); b.rect(2, 3, 3, 6, c.dark); b.rect(11, 3, 3, 6, c.dark); b.vline(8, 3, 13, c.light); b.hline(4, 11, 8, c.gem); },
    leather: (b, c) => { b.rect(3, 3, 10, 10, c.main); b.rect(6, 2, 4, 2, OUT); b.line(4, 4, 11, 11, c.dark); b.hline(3, 12, 10, WOOD.d); b.set(8, 10, c.gem); },
    plate: (b, c) => { b.rect(3, 3, 10, 10, STEEL.m); b.rect(1, 3, 3, 3, c.main); b.rect(12, 3, 3, 3, c.main); b.rect(6, 4, 4, 8, c.main); b.hline(3, 12, 3, STEEL.l); b.set(8, 6, c.gem); },
  },
  pants: {
    cloth: (b, c) => { b.rect(4, 2, 8, 3, c.main); b.rect(4, 5, 3, 9, c.main); b.rect(9, 5, 3, 9, c.main); b.hline(4, 11, 2, c.light); },
    leather: (b, c) => { b.rect(4, 2, 8, 3, c.main); b.rect(4, 5, 3, 9, c.dark); b.rect(9, 5, 3, 9, c.dark); b.hline(4, 11, 3, WOOD.d); },
    plate: (b, c) => { b.rect(4, 2, 8, 3, STEEL.m); b.rect(4, 5, 3, 9, STEEL.m); b.rect(9, 5, 3, 9, STEEL.m); b.hline(4, 6, 9, c.main); b.hline(9, 11, 9, c.main); },
  },
  gloves: {
    cloth: (b, c) => { b.rect(3, 4, 4, 8, c.main); b.rect(9, 4, 4, 8, c.main); b.hline(3, 6, 11, c.light); b.hline(9, 12, 11, c.light); },
    leather: (b, c) => { b.rect(3, 4, 4, 8, c.dark); b.rect(9, 4, 4, 8, c.dark); b.rect(2, 7, 2, 3, c.dark); b.rect(12, 7, 2, 3, c.dark); b.hline(3, 6, 10, c.main); b.hline(9, 12, 10, c.main); },
    plate: (b, c) => { b.rect(3, 4, 4, 8, STEEL.m); b.rect(9, 4, 4, 8, STEEL.m); b.hline(3, 6, 4, STEEL.l); b.hline(9, 12, 4, STEEL.l); b.hline(3, 6, 10, c.main); b.hline(9, 12, 10, c.main); },
  },
  boots: {
    cloth: (b, c) => { b.rect(3, 6, 3, 6, c.main); b.rect(3, 11, 5, 2, c.dark); b.rect(9, 6, 3, 6, c.main); b.rect(9, 11, 5, 2, c.dark); },
    leather: (b, c) => { b.rect(3, 3, 4, 9, WOOD.m); b.rect(3, 11, 6, 3, WOOD.d); b.rect(9, 3, 4, 9, WOOD.m); b.rect(9, 11, 6, 3, WOOD.d); b.hline(3, 6, 4, c.main); b.hline(9, 12, 4, c.main); },
    plate: (b, c) => { b.rect(3, 3, 4, 9, STEEL.m); b.rect(3, 11, 6, 3, STEEL.d); b.rect(9, 3, 4, 9, STEEL.m); b.rect(9, 11, 6, 3, STEEL.d); b.hline(3, 6, 6, c.main); b.hline(9, 12, 6, c.main); },
  },
  belt: {
    cloth: (b, c) => { b.rect(1, 6, 14, 4, c.main); b.rect(6, 5, 4, 6, c.gem); b.line(9, 10, 11, 14, c.main); },
    leather: (b, c) => { b.rect(1, 6, 14, 4, WOOD.m); b.rect(6, 5, 4, 6, c.light); b.rect(7, 7, 2, 2, WOOD.m); },
    plate: (b, c) => { b.rect(1, 6, 14, 4, STEEL.m); b.rect(6, 5, 4, 6, c.main); b.set(7, 7, c.gem); },
  },
  cape: {
    cloth: (b, c) => { b.rect(4, 2, 8, 2, c.light); for (let y = 4; y < 15; y++) b.hline(4 - Math.floor((y - 4) / 3), 11 + Math.floor((y - 4) / 3), y, y % 3 ? c.main : c.dark); b.set(8, 3, c.gem); },
    leather: (b, c) => { b.rect(4, 2, 8, 2, WOOD.d); for (let y = 4; y < 15; y++) b.hline(4 - Math.floor((y - 4) / 3), 11 + Math.floor((y - 4) / 3), y, c.main); b.set(8, 3, c.gem); },
    plate: (b, c) => { b.rect(3, 2, 10, 2, STEEL.m); for (let y = 4; y < 15; y++) b.hline(4 - Math.floor((y - 4) / 3), 11 + Math.floor((y - 4) / 3), y, c.main); b.vline(8, 4, 14, c.light); },
  },
};
const amulet: Draw = (b, c, l) => { b.line(3, 2, 8, 9, "#c99a3b"); b.line(13, 2, 8, 9, "#c99a3b"); b.ellipse(8, 11, 2 + (l >= 3 ? 1 : 0), 2 + (l >= 3 ? 1 : 0), c.main); b.set(8, 11, c.gem); b.set(7, 10, "#fff"); };
const ring: Draw = (b, c, l) => { b.ellipse(8, 10, 4, 4, "#e0b54a"); for (let y = 8; y <= 12; y++) for (let x = 6; x <= 10; x++) if ((x - 8) ** 2 + (y - 10) ** 2 <= 4) b.data.fill(0, (y * 16 + x) * 4, (y * 16 + x) * 4 + 4); b.ellipse(8, 5, 2 + (l >= 4 ? 1 : 0), 2, c.gem); b.set(7, 4, "#fff"); };

function icon(draw: Draw, tier: Tier): PixBuf {
  const b = new PixBuf(16, 16);
  draw(b, P[tier], TIERS.indexOf(tier));
  b.outline(OUT);
  return b;
}

export function buildIconSprites(): Record<string, PixBuf> {
  const out: Record<string, PixBuf> = {};
  for (const tier of TIERS) {
    for (const cls of Object.keys(weapon) as ClassId[]) {
      out[`icons/weapon-${cls}-${tier}.png`] = icon(weapon[cls], tier);
      out[`icons/offhand-${cls}-${tier}.png`] = icon(offhand[cls], tier);
    }
    for (const [slot, fams] of Object.entries(armor))
      for (const fam of Object.keys(fams) as ArmorFamily[]) out[`icons/${slot}-${fam}-${tier}.png`] = icon(fams[fam], tier);
    out[`icons/amulet-any-${tier}.png`] = icon(amulet, tier);
    out[`icons/ring-any-${tier}.png`] = icon(ring, tier);
  }
  // App icons: a mythic chest on night background.
  for (const size of [192, 512]) {
    const base = new PixBuf(32, 32);
    base.rect(0, 0, 32, 32, "#12101f");
    base.rect(6, 12, 20, 14, "#7a4c2a");
    base.rect(6, 8, 20, 6, "#a16b3d");
    base.hline(6, 25, 14, "#f2c94c");
    base.rect(14, 12, 4, 5, "#f2c94c");
    base.set(15, 14, "#140d08");
    for (const [x, y] of [[4, 5], [27, 4], [24, 9], [8, 4], [16, 3]]) base.set(x, y, "#ff4d5e");
    base.set(16, 5, "#6ff7ff");
    const scale = size / 32;
    const big = new PixBuf(size, size);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) big.rect(x * scale, y * scale, scale, scale, base.get(x, y));
    out[`icons/app-${size}.png`] = big;
  }
  return out;
}
