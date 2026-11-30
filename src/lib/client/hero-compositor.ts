"use client";
import { EYE_COLORS, HAIR_COLORS, KEY_COLORS, SKIN_TONES, type Appearance } from "@/lib/character/appearance";
import type { ClassId } from "@/lib/character/classes";
import { ARMOR_FAMILY_BY_CLASS, FRAME, FRONT_FRAMES, POSES, gearTier, gearUnique, heroSheet, type EquippedTiers, type GearKey, type HeroView } from "@/lib/sprites/hero-manifest";

/**
 * Builds a composited hero sheet (2 rows × POSES.length frames: row 0 eyes open, row 1 blinking)
 * from the layer sheets, swapping key colors for the chosen palette. Results are cached.
 */

const imageCache = new Map<string, Promise<HTMLImageElement>>();
function loadImage(url: string): Promise<HTMLImageElement> {
  let p = imageCache.get(url);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Failed to load ${url}`));
      img.src = url;
    });
    imageCache.set(url, p);
  }
  return p;
}

function hexToRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function swapMap(a: Appearance): Map<number, [number, number, number]> {
  const key = (rgb: [number, number, number]) => (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
  const m = new Map<number, [number, number, number]>();
  KEY_COLORS.skin.forEach((k, i) => m.set(key(hexToRgb(k)), hexToRgb(SKIN_TONES[a.skinTone].colors[i])));
  KEY_COLORS.hair.forEach((k, i) => m.set(key(hexToRgb(k)), hexToRgb(HAIR_COLORS[a.hairColor].colors[i])));
  m.set(key(hexToRgb(KEY_COLORS.eye[0])), hexToRgb(EYE_COLORS[a.eyeColor].color));
  return m;
}

export interface HeroLook {
  appearance: Appearance;
  cls: ClassId;
  gear: EquippedTiers;
  /** default "side" */
  view?: HeroView;
}

export function heroLookKey(look: HeroLook): string {
  const a = look.appearance;
  const g = look.gear;
  return [look.view ?? "side", a.race, a.bodyType, a.skinTone, a.face, a.hairStyle, a.hairColor, a.eyeColor, look.cls, ...Object.entries(g).sort().map(([k, v]) => `${k}:${v}`)].join("|");
}

/** row: a fixed sheet row, or "blink" (row 0 open / row 1 closed, following the output row). */
export type Layer = { url: string; row: number | "blink" };

export function heroLayerUrls(look: HeroLook): Layer[] {
  const { appearance: a, cls, gear } = look;
  const view = look.view ?? "side";
  const fam = ARMOR_FAMILY_BY_CLASS[cls];
  /** A Mythic unique has its own art; everything else is drawn per tier. */
  const piece = (k: GearKey, normal: (t: ReturnType<typeof gearTier>) => string) => {
    const u = gearUnique(k);
    return u ? heroSheet.unique(u, view) : normal(gearTier(k));
  };
  const armor = (slot: "chest" | "helmet" | "pants" | "cape" | "gloves" | "boots" | "belt") => {
    const k = gear[slot];
    return k ? { url: piece(k, (t) => heroSheet.armor(slot, fam, t, view)), row: 0 as const } : null;
  };
  const layers: (Layer | null)[] = [
    { url: heroSheet.hair(a.hairStyle, view), row: 0 },
    armor("cape"),
    { url: heroSheet.body(a.bodyType, view), row: 0 },
    { url: heroSheet.face(a.face, view), row: "blink" },
    // Front hair (the skull cap / bangs) is hidden under a helmet so it never pokes through.
    gear.helmet ? null : { url: heroSheet.hair(a.hairStyle, view), row: 1 },
    armor("pants"),
    armor("boots"),
    armor("chest"),
    armor("belt"),
    armor("gloves"),
    // race features (ears, tusks, beard…) sit over body armor but under the helmet — humans have none
    a.race && a.race !== "human" ? { url: heroSheet.race(a.race, view), row: 0 } : null,
    armor("helmet"),
    gear.offhand ? { url: piece(gear.offhand, (t) => heroSheet.offhand(cls, t, view)), row: 0 } : null,
    gear.weapon ? { url: piece(gear.weapon, (t) => heroSheet.weapon(cls, t, view)), row: 0 } : null,
    gear.amulet ? { url: piece(gear.amulet, (t) => heroSheet.amulet(t, view)), row: 0 } : null,
  ];
  return layers.filter((l): l is Layer => !!l);
}

/** Frames per row in a composed sheet. */
export const framesFor = (view: HeroView = "side") => (view === "front" ? FRONT_FRAMES : POSES.length);

const sheetCache = new Map<string, Promise<HTMLCanvasElement>>();

export function composeHero(look: HeroLook): Promise<HTMLCanvasElement> {
  const cacheKey = heroLookKey(look);
  let p = sheetCache.get(cacheKey);
  if (!p) {
    p = (async () => {
      const layers = heroLayerUrls(look);
      // A missing layer (art not drawn yet) is skipped instead of breaking the whole hero.
      const images = await Promise.all(layers.map((l) => loadImage(l.url).catch(() => null)));
      const canvas = document.createElement("canvas");
      canvas.width = FRAME * framesFor(look.view);
      canvas.height = FRAME * 2;
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      ctx.imageSmoothingEnabled = false;
      for (let row = 0; row < 2; row++) {
        layers.forEach((l, i) => {
          const img = images[i];
          if (!img) return;
          const srcRow = l.row === "blink" ? row : l.row;
          if (img.height < (srcRow + 1) * FRAME) return;
          const w = Math.min(canvas.width, img.width);
          ctx.drawImage(img, 0, srcRow * FRAME, w, FRAME, 0, row * FRAME, w, FRAME);
        });
      }
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const map = swapMap(look.appearance);
      const d = data.data;
      for (let i = 0; i < d.length; i += 4) {
        if (!d[i + 3]) continue;
        const rgb = map.get((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
        if (rgb) {
          d[i] = rgb[0];
          d[i + 1] = rgb[1];
          d[i + 2] = rgb[2];
        }
      }
      ctx.putImageData(data, 0, 0);
      return canvas;
    })();
    sheetCache.set(cacheKey, p);
    if (sheetCache.size > 40) sheetCache.delete(sheetCache.keys().next().value!);
  }
  return p;
}
