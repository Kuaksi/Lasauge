"use client";
import { EYE_COLORS, HAIR_COLORS, KEY_COLORS, SKIN_TONES, type Appearance } from "@/lib/character/appearance";
import type { ClassId } from "@/lib/character/classes";
import { ARMOR_FAMILY_BY_CLASS, FRAME, POSES, heroSheet, type EquippedTiers } from "@/lib/sprites/hero-manifest";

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
}

export function heroLookKey(look: HeroLook): string {
  const a = look.appearance;
  const g = look.gear;
  return [a.bodyType, a.skinTone, a.face, a.hairStyle, a.hairColor, a.eyeColor, look.cls, ...Object.entries(g).sort().map(([k, v]) => `${k}:${v}`)].join("|");
}

/** row: a fixed sheet row, or "blink" (row 0 open / row 1 closed, following the output row). */
export type Layer = { url: string; row: number | "blink" };

export function heroLayerUrls(look: HeroLook): Layer[] {
  const { appearance: a, cls, gear } = look;
  const fam = ARMOR_FAMILY_BY_CLASS[cls];
  const layers: Layer[] = [{ url: heroSheet.hair(a.hairStyle), row: 0 }];
  if (gear.cape) layers.push({ url: heroSheet.armor("cape", fam, gear.cape), row: 0 });
  layers.push(
    { url: heroSheet.body(a.bodyType), row: 0 },
    { url: heroSheet.face(a.face), row: "blink" },
  );
  // Front hair (the skull cap / bangs) is hidden under a helmet so it never pokes through.
  if (!gear.helmet) layers.push({ url: heroSheet.hair(a.hairStyle), row: 1 });
  if (gear.pants) layers.push({ url: heroSheet.armor("pants", fam, gear.pants), row: 0 });
  if (gear.boots) layers.push({ url: heroSheet.armor("boots", fam, gear.boots), row: 0 });
  if (gear.chest) layers.push({ url: heroSheet.armor("chest", fam, gear.chest), row: 0 });
  if (gear.belt) layers.push({ url: heroSheet.armor("belt", fam, gear.belt), row: 0 });
  if (gear.gloves) layers.push({ url: heroSheet.armor("gloves", fam, gear.gloves), row: 0 });
  if (gear.helmet) layers.push({ url: heroSheet.armor("helmet", fam, gear.helmet), row: 0 });
  if (gear.offhand) layers.push({ url: heroSheet.offhand(cls, gear.offhand), row: 0 });
  if (gear.weapon) layers.push({ url: heroSheet.weapon(cls, gear.weapon), row: 0 });
  if (gear.amulet) layers.push({ url: heroSheet.amulet(gear.amulet), row: 0 });
  return layers;
}

const sheetCache = new Map<string, Promise<HTMLCanvasElement>>();

export function composeHero(look: HeroLook): Promise<HTMLCanvasElement> {
  const cacheKey = heroLookKey(look);
  let p = sheetCache.get(cacheKey);
  if (!p) {
    p = (async () => {
      const layers = heroLayerUrls(look);
      const images = await Promise.all(layers.map((l) => loadImage(l.url)));
      const canvas = document.createElement("canvas");
      canvas.width = FRAME * POSES.length;
      canvas.height = FRAME * 2;
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      ctx.imageSmoothingEnabled = false;
      for (let row = 0; row < 2; row++) {
        layers.forEach((l, i) => {
          const srcRow = l.row === "blink" ? row : l.row;
          ctx.drawImage(images[i], 0, srcRow * FRAME, canvas.width, FRAME, 0, row * FRAME, canvas.width, FRAME);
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
