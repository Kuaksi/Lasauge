/**
 * Hero auras, from equipped gear (drawn around the hero's silhouette in PaperDoll):
 *   • Legendary — just a soft gold highlight.
 *   • Mythic — an exotic aura themed on the game the Mythic item references (holy light, dark frost,
 *     energy shield, star power, radiant neon, dragon fire…). The first Mythic in slot order picks it.
 *   • Wife Aggro (LASAUGE!) — a Super Saiyan aura: tall golden flames and crackling blue lightning.
 *   • Psycho-Frame Core (Gundam daily raid) — the Newtype Aura: green psycho-frame glow with white flashes.
 *   • Creator's Spark (Kuaksi only) — GENESIS: a living galaxy with twinkling stars, a golden halo,
 *     three little worlds orbiting the hero and a constellation ring at the feet.
 * Other LASAUGE! cosmetics give no aura.
 */
import { UNIQUE_BY_ID } from "@/lib/gear/uniques";
import { gearTier, gearUnique, type EquippedTiers } from "@/lib/sprites/hero-manifest";

export type RGB = [number, number, number];

export interface AuraStyle {
  id: string;
  /** label on the Hero page */
  name: string;
  /** glow thickness around the silhouette (px, ≤ 6) */
  radius: number;
  /** extra flame spikes rising above the hero (px, 0 = none) */
  spikes: number;
  /** peak opacity 0–1 */
  alpha: number;
  /** flicker speed (higher = faster) */
  speed: number;
  /** colour of an aura pixel at time t (ms), position x/y and flicker 0–1 */
  color: (t: number, x: number, y: number, flick: number) => RGB;
  /** chance per frame of a rising spark, and its colour */
  sparks: number;
  sparkColor: (t: number) => string;
  /** glowing rune ring at the feet */
  runes: RGB | "rainbow" | null;
  /** blue lightning arcs (Super Saiyan 2!) */
  lightning: boolean;
  /** white stars twinkling inside the glow */
  twinkle?: boolean;
  /** a glowing halo over the head */
  halo?: RGB;
  /** little worlds orbiting the hero (passing behind and in front) */
  orbits?: RGB[];
}

export function hsl(h: number, l = 60): RGB {
  const c = 1 - Math.abs((2 * l) / 100 - 1);
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l / 100 - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const pick = (cs: string[]) => cs[Math.floor(Math.random() * cs.length)];

export const AURAS: Record<string, AuraStyle> = {
  legendary: {
    id: "legendary", name: "★ Legendary Glow", radius: 1, spikes: 0, alpha: 0.55, speed: 1,
    color: (_t, _x, _y, f) => [255, 200 + 40 * f, 90], sparks: 0.06, sparkColor: () => pick(["#ffd23f", "#fff3b0"]), runes: null, lightning: false,
  },
  // Zelda — holy light: white-gold radiance with golden motes
  light: {
    id: "light", name: "✦ Holy Light Aura", radius: 3, spikes: 2, alpha: 0.95, speed: 0.7,
    color: (_t, _x, _y, f) => mix([255, 196, 50], [255, 248, 190], f), sparks: 0.45, sparkColor: () => pick(["#fff7c2", "#ffe066", "#ffffff"]), runes: [255, 220, 120], lightning: false,
  },
  // WoW — dark frost: black-purple shadow with icy blue edges
  dark: {
    id: "dark", name: "☠ Dark Frost Aura", radius: 3, spikes: 3, alpha: 0.85, speed: 0.9,
    color: (_t, _x, y, f) => (f > 0.8 && y % 3 === 0 ? [140, 210, 255] : mix([70, 20, 120], [150, 60, 230], f)), sparks: 0.5, sparkColor: () => pick(["#2a0f3d", "#6a2fa0", "#9fdcff"]), runes: [120, 60, 200], lightning: false,
  },
  // Halo — energy shield: cyan shimmer flickering around the armour
  shield: {
    id: "shield", name: "⬡ Energy Shield Aura", radius: 2, spikes: 0, alpha: 0.8, speed: 2.4,
    color: (t, x, y, f) => (Math.sin(t / 60 + x * 1.7 + y * 1.3) > 0.6 ? [235, 255, 255] : mix([30, 150, 255], [80, 230, 255], f)), sparks: 0.3, sparkColor: () => pick(["#7fe9ff", "#ffffff", "#3fa0ff"]), runes: [60, 200, 255], lightning: false,
  },
  // Mario — star power: fast rainbow flashing
  star: {
    id: "star", name: "★ Star Power Aura", radius: 3, spikes: 1, alpha: 0.85, speed: 2,
    color: (t, x, y) => hsl((t / 2.5 + y * 14 + x * 4) % 360, 60), sparks: 0.7, sparkColor: (t) => `hsl(${(t / 4 + Math.random() * 180) % 360} 100% 70%)`, runes: "rainbow", lightning: false,
  },
  // Valorant — radiant neon: crimson and teal
  radiant: {
    id: "radiant", name: "◆ Radiant Aura", radius: 2, spikes: 2, alpha: 0.8, speed: 1.4,
    color: (t, x, y, f) => ((Math.floor(t / 400) + x + y) % 2 ? mix([255, 50, 90], [255, 140, 160], f) : mix([20, 220, 200], [150, 255, 240], f)), sparks: 0.45, sparkColor: () => pick(["#ff4d6d", "#2fe0c8", "#ffffff"]), runes: [255, 70, 110], lightning: false,
  },
  // CS:GO — dragon fire: orange-red flames like a certain dragon rifle skin
  dragon: {
    id: "dragon", name: "🐉 Dragon Fire Aura", radius: 3, spikes: 4, alpha: 0.85, speed: 1.3,
    color: (_t, _x, y, f) => mix([200, 40, 10], [255, 200, 60], Math.min(1, f * 0.8 + (64 - y) / 120)), sparks: 0.6, sparkColor: () => pick(["#ff7a1f", "#ffd23f", "#ff3d1f"]), runes: [255, 120, 30], lightning: false,
  },
  // Minecraft / NES — retro emerald pixels
  emerald: {
    id: "emerald", name: "◼ Emerald Pixel Aura", radius: 2, spikes: 1, alpha: 0.75, speed: 0.8,
    color: (t, x, y) => ((x + y + Math.floor(t / 300)) % 3 === 0 ? [180, 255, 190] : [30, 190, 90]), sparks: 0.35, sparkColor: () => pick(["#3fd35c", "#b4ffbe", "#1f8a3f"]), runes: [60, 210, 110], lightning: false,
  },
  // Assassin's Creed / Final Fantasy — white smoke & arcane violet
  arcane: {
    id: "arcane", name: "✧ Arcane Mist Aura", radius: 3, spikes: 1, alpha: 0.7, speed: 0.6,
    color: (_t, _x, _y, f) => mix([150, 120, 255], [240, 235, 255], f), sparks: 0.4, sparkColor: () => pick(["#c9b6ff", "#ffffff", "#8a6bff"]), runes: [170, 140, 255], lightning: false,
  },
  // Wife Aggro — SUPER SAIYAN: tall spiky golden flames + blue lightning
  saiyan: {
    id: "saiyan", name: "⚡ Super Saiyan Aura", radius: 5, spikes: 11, alpha: 1, speed: 2.2,
    color: (_t, _x, y, f) => mix([255, 160, 0], [255, 240, 110], Math.min(1, f * 0.7 + (64 - y) / 160)), sparks: 0.8, sparkColor: () => pick(["#ffe14a", "#fff7b0", "#ffffff", "#7fd3ff"]), runes: [255, 220, 60], lightning: true,
  },
  // Psycho-Frame Core (Gundam daily raid) — NEWTYPE: a green psycho-frame glow pulsing up the body, white flashes
  newtype: {
    id: "newtype", name: "✧ Newtype Aura", radius: 4, spikes: 5, alpha: 0.95, speed: 1.6,
    color: (t, x, y, f) => (Math.sin(t / 140 - y / 3 + x / 9) > 0.75 ? [225, 255, 235] : mix([20, 190, 100], [120, 255, 180], f)), sparks: 0.55, sparkColor: () => pick(["#7dffb4", "#ffffff", "#1fbf6a", "#b6ffd6"]), runes: [60, 230, 140], lightning: false, twinkle: true,
  },
  // Kuaksi, the Creator — GENESIS: a living galaxy (violet → magenta → cyan), stars, halo, orbiting worlds
  creator: {
    id: "creator", name: "✦ Creator Aura · Genesis", radius: 4, spikes: 6, alpha: 1, speed: 1.1,
    color: (t, x, y, f) => {
      const k = 0.5 + 0.5 * Math.sin(t / 900 + y / 7 - x / 11);
      const base = k < 0.5 ? mix([70, 30, 210], [190, 50, 255], k * 2) : mix([190, 50, 255], [255, 80, 200], (k - 0.5) * 2);
      return f > 0.85 ? mix(base, [110, 235, 255], 0.65) : base;
    },
    sparks: 0.75, sparkColor: () => pick(["#ffffff", "#fff3b0", "#a8f4ff", "#ff9af0", "#c9a8ff"]), runes: "rainbow", lightning: false,
    twinkle: true, halo: [255, 214, 90], orbits: [[255, 210, 80], [90, 220, 255], [255, 110, 220]],
  },
};

const FRANCHISE_AURA: Record<string, keyof typeof AURAS> = {
  Zelda: "light",
  WoW: "dark",
  Halo: "shield",
  Mario: "star",
  Valorant: "radiant",
  "CS:GO": "dragon",
  Minecraft: "emerald",
  NES: "emerald",
  "Assassin's Creed": "arcane",
  "Final Fantasy": "arcane",
};

/** The game a Mythic unique references, from the "(Game)" at the end of its lore. */
export function franchiseOf(uniqueId: string): string | null {
  const lore = UNIQUE_BY_ID[uniqueId]?.lore ?? "";
  return lore.match(/\(([^)]+)\)\s*$/)?.[1] ?? null;
}

const SLOT_ORDER = ["weapon", "chest", "helmet", "offhand", "cape", "amulet", "ring", "gloves", "pants", "boots", "belt"] as const;

export function auraFor(gear: EquippedTiers): AuraStyle | null {
  if (String(gear.ring ?? "").endsWith("@creator-spark")) return AURAS.creator;
  if (String(gear.ring ?? "").endsWith("@wife-aggro")) return AURAS.saiyan;
  if (String(gear.ring ?? "").endsWith("@gundam-aura")) return AURAS.newtype;
  for (const slot of SLOT_ORDER) {
    const k = gear[slot];
    if (!k) continue;
    const u = gearUnique(k);
    // a Mythic one-of-a-kind, or the cosmetic copy of one that every hero owns
    if (gearTier(k) !== "mythic" && !(u && UNIQUE_BY_ID[u] && UNIQUE_BY_ID[u].tier !== "lasauge")) continue;
    const style = (u && FRANCHISE_AURA[franchiseOf(u) ?? ""]) || "star";
    return AURAS[style];
  }
  if (Object.values(gear).some((k) => k && gearTier(k) === "legendary")) return AURAS.legendary;
  return null;
}
