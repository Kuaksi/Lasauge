"use client";
import { useEffect, useRef, useState } from "react";
import type { Appearance } from "@/lib/character/appearance";
import type { ClassId } from "@/lib/character/classes";
import { prefersReducedMotion } from "@/lib/client/prefs";
import { composeHero } from "@/lib/client/hero-compositor";
import { FRAME, POSE_INDEX, type EquippedTiers, type HeroView, type PoseName } from "@/lib/sprites/hero-manifest";
import { cn } from "@/components/ui";
import { auraFor, hsl } from "./auras";

export interface PaperDollProps {
  appearance: Appearance;
  cls: ClassId;
  gear?: EquippedTiers;
  scale?: number;
  facing?: "left" | "right";
  animate?: boolean;
  /** Play a one-off pose (e.g. "cast0") instead of idling. */
  pose?: PoseName;
  className?: string;
  label?: string;
  /** "front" (default, faces the viewer) or "side". Non-idle poses always use the side view. */
  view?: HeroView;
}

const IDLE: PoseName[] = ["idle0", "idle1", "idle2", "idle3"];

/** cheap deterministic 0–1 noise for twinkling stars */
const starHash = (x: number, y: number, k: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

interface Spark { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }

/** Distance-to-silhouette rings (1..maxR px) for each pose frame of a composited sheet. */
function silhouetteRings(sheet: HTMLCanvasElement, maxR = 3): Uint8Array[] {
  const ctx = sheet.getContext("2d", { willReadFrequently: true })!;
  const out: Uint8Array[] = [];
  const frames = sheet.width / FRAME;
  for (let f = 0; f < frames; f++) {
    const d = ctx.getImageData(f * FRAME, 0, FRAME, FRAME).data;
    const dist = new Uint8Array(FRAME * FRAME).fill(255);
    for (let i = 0; i < FRAME * FRAME; i++) if (d[i * 4 + 3] > 0) dist[i] = 0;
    for (let r = 1; r <= maxR; r++)
      for (let y = 0; y < FRAME; y++)
        for (let x = 0; x < FRAME; x++) {
          const i = y * FRAME + x;
          if (dist[i] !== 255) continue;
          const near = (xx: number, yy: number) => xx >= 0 && yy >= 0 && xx < FRAME && yy < FRAME && dist[yy * FRAME + xx] === r - 1;
          if (near(x - 1, y) || near(x + 1, y) || near(x, y - 1) || near(x, y + 1)) dist[i] = r;
        }
    out.push(dist);
  }
  return out;
}

export { auraFor } from "./auras";

/** Animated, layered hero render (breathing + blinking + gear glow). */
export function PaperDoll({ appearance, cls, gear = {}, scale = 4, facing = "right", animate = true, pose, className, label, view = "front" }: PaperDollProps) {
  const effView: HeroView = pose && !pose.startsWith("idle") ? "side" : view;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [sheet, setSheet] = useState<HTMLCanvasElement | null>(null);
  const gearKey = JSON.stringify(gear);

  useEffect(() => {
    let alive = true;
    composeHero({ appearance, cls, gear: JSON.parse(gearKey) as EquippedTiers, view: effView })
      .then((s) => alive && setSheet(s))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [appearance, cls, gearKey, effView]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sheet) return;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    const reduced = prefersReducedMotion();
    const gearNow = JSON.parse(gearKey) as EquippedTiers;
    const aura = auraFor(gearNow);
    const rings = aura ? silhouetteRings(sheet, aura.radius) : null;
    const auraCanvas = document.createElement("canvas");
    auraCanvas.width = FRAME;
    auraCanvas.height = FRAME;
    const actx = auraCanvas.getContext("2d")!;
    const auraImg = actx.createImageData(FRAME, FRAME);
    const sparks: Spark[] = [];
    let frame = 0;
    let blinkUntil = 0;
    let nextBlink = performance.now() + 1500 + Math.random() * 2500;
    let raf = 0;
    let last = 0;

    /** top-most aura pixel per column, per pose (flames rise from it) */
    const tops = new Map<number, Int16Array>();
    const topsFor = (poseIdx: number) => {
      let t = tops.get(poseIdx);
      if (t || !rings || !aura) return t;
      t = new Int16Array(FRAME).fill(-1);
      const dist = rings[poseIdx];
      if (!dist) return t;
      for (let x = 0; x < FRAME; x++)
        for (let y = 0; y < FRAME; y++)
          if (dist[y * FRAME + x] <= aura.radius) {
            t[x] = y;
            break;
          }
      tops.set(poseIdx, t);
      return t;
    };
    let bolts: { pts: [number, number][]; until: number }[] = [];

    const put = (d: Uint8ClampedArray, x: number, y: number, c: [number, number, number], a: number) => {
      if (x < 0 || y < 0 || x >= FRAME || y >= FRAME) return;
      const o = (y * FRAME + x) * 4;
      if (d[o + 3] >= a * 255) return;
      d[o] = c[0];
      d[o + 1] = c[1];
      d[o + 2] = c[2];
      d[o + 3] = Math.max(0, Math.min(255, a * 255));
    };

    const drawAura = (poseIdx: number, now: number) => {
      if (!aura || !rings) return;
      const dist = rings[poseIdx];
      // the sheet for a new view may still be loading
      if (!dist) return;
      const d = auraImg.data;
      const t = reduced ? 0 : now;
      const sp = aura.speed;
      for (let y = 0; y < FRAME; y++)
        for (let x = 0; x < FRAME; x++) {
          const i = y * FRAME + x;
          const r = dist[i];
          const o = i * 4;
          d[o + 3] = 0;
          if (r === 0 || r > aura.radius) continue;
          // flames flicker upward: phase depends on y and time
          const flick = 0.55 + 0.45 * Math.sin((t * sp) / 110 + y * 0.9 + x * 0.35);
          const alpha = (1 - (r - 1) / (aura.radius + 0.5)) * flick * aura.alpha;
          let [cr, cg, cb] = aura.color(t, x, y, flick);
          // twinkling stars: a few glow pixels flash white for a moment
          if (aura.twinkle && starHash(x, y, Math.floor(t / 160)) < 0.05) [cr, cg, cb] = [255, 255, 255];
          d[o] = cr;
          d[o + 1] = cg;
          d[o + 2] = cb;
          d[o + 3] = Math.max(0, Math.min(255, alpha * 255));
        }
      // flame tongues rising above the hero (Super Saiyan = tall jagged spikes)
      if (aura.spikes > 0) {
        const top = topsFor(poseIdx)!;
        for (let x = 0; x < FRAME; x++) {
          const y0 = top[x];
          if (y0 < 0) continue;
          const wave = 0.5 + 0.5 * Math.sin((t * sp) / 90 + x * 1.7) * Math.sin((t * sp) / 230 - x * 0.6);
          const jag = aura.id === "saiyan" ? (x % 3 === 1 ? 1 : x % 3 === 0 ? 0.55 : 0.3) : 1;
          const h = Math.round(aura.spikes * wave * jag);
          for (let k = 1; k <= h; k++) {
            const flick = 1 - k / (h + 1);
            put(d, x, y0 - k, aura.color(t, x, y0 - k, flick), flick * aura.alpha * 0.9);
          }
        }
      }
      // crackling lightning (Super Saiyan 2)
      if (aura.lightning) {
        bolts = bolts.filter((b) => b.until > now);
        if (!reduced && Math.random() < 0.06) {
          let x = 18 + Math.random() * 28, y = 14 + Math.random() * 30;
          const pts: [number, number][] = [];
          for (let k = 0; k < 8; k++) {
            pts.push([Math.round(x), Math.round(y)]);
            x += (Math.random() - 0.5) * 4;
            y += 1 + Math.random() * 2;
          }
          bolts.push({ pts, until: now + 90 + Math.random() * 90 });
        }
        for (const b of bolts)
          for (const [bx, by] of b.pts) {
            put(d, bx, by, [235, 250, 255], 1);
            put(d, bx + 1, by, [90, 180, 255], 0.85);
          }
      }
      actx.putImageData(auraImg, 0, 0);
      // additive blend: the aura glows instead of muddying the background
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(auraCanvas, 0, 0, FRAME * scale, FRAME * scale);
      ctx.globalCompositeOperation = "source-over";
    };

    const drawRunes = (now: number) => {
      if (!aura?.runes) return;
      const t = reduced ? 0 : now / 900;
      const cx = 32, cy = 60, rx = 20, ry = 3.2;
      for (let k = 0; k < 28; k++) {
        const a = (k / 28) * Math.PI * 2 + t;
        if (k % 4 === 3) continue;
        const [r, g, b] = aura.runes === "rainbow" ? hsl(((k * 360) / 28 + now / 10) % 360, 65) : aura.runes;
        ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${k % 2 ? 0.95 : 0.6})`;
        ctx.fillRect(Math.round(cx + Math.cos(a) * rx) * scale, Math.round(cy + Math.sin(a) * ry) * scale, scale, scale);
      }
    };

    /** head top (y) and centre (x) of the silhouette, per pose (for the halo) */
    const heads = new Map<number, { x: number; y: number }>();
    const headFor = (poseIdx: number) => {
      let h = heads.get(poseIdx);
      if (h || !rings) return h;
      const dist = rings[poseIdx];
      let top = -1;
      for (let y = 0; y < FRAME && top < 0; y++) for (let x = 0; x < FRAME; x++) if (dist[y * FRAME + x] === 0) { top = y; break; }
      let sx = 0, n = 0;
      for (let y = top; y < top + 6; y++) for (let x = 0; x < FRAME; x++) if (dist[y * FRAME + x] === 0) { sx += x; n++; }
      h = { x: n ? sx / n : 32, y: top };
      heads.set(poseIdx, h);
      return h;
    };

    const px = (x: number, y: number, c: number[], a: number) => {
      ctx.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
      ctx.fillRect(Math.round(x) * scale, Math.round(y) * scale, scale, scale);
    };

    /** a golden halo floating over the head, a bright glint running around it */
    const drawHalo = (poseIdx: number, now: number) => {
      if (!aura?.halo) return;
      const h = headFor(poseIdx);
      if (!h || h.y < 0) return;
      const t = reduced ? 0 : now;
      const cx = h.x, cy = h.y - 4 + (reduced ? 0 : Math.round(Math.sin(t / 500))), rx = 6.5, ry = 1.8;
      const glint = (t / 220) % 28;
      const [r, g, b] = aura.halo;
      for (let k = 0; k < 28; k++) {
        const a = (k / 28) * Math.PI * 2;
        const near = Math.min(Math.abs(k - glint), 28 - Math.abs(k - glint));
        // solid gold ring (darker on the far side), with a white glint running around it
        const c = near < 1.5 ? [255, 255, 240] : Math.sin(a) < 0 ? [r * 0.8, g * 0.75, b * 0.6] : aura.halo;
        px(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, c, 1);
      }
    };

    /** little worlds circling the hero; `front` picks the half of the orbit nearer the viewer */
    const drawOrbits = (now: number, front: boolean) => {
      if (!aura?.orbits) return;
      const t = reduced ? 0 : now;
      const n = aura.orbits.length;
      aura.orbits.forEach((c, i) => {
        const a = t / 650 + (i * Math.PI * 2) / n;
        if (Math.sin(a) > 0 !== front) return;
        // below the face: around the chest, waist and knees
        const cx = 32, cy = [48, 52, 56][i % 3], rx = [21, 19, 17][i % 3], ry = 5;
        // fading trail, then the world itself (2×2 with a bright core)
        for (let k = 6; k >= 1; k--) {
          const b = a - k * 0.09;
          px(cx + Math.cos(b) * rx, cy + Math.sin(b) * ry, c, 0.55 * (1 - k / 7));
        }
        const x = Math.round(cx + Math.cos(a) * rx), y = Math.round(cy + Math.sin(a) * ry);
        ctx.globalCompositeOperation = "lighter";
        px(x - 1, y, c, 0.5); px(x + 2, y + 1, c, 0.5); px(x, y - 1, c, 0.5); px(x + 1, y + 2, c, 0.5);
        ctx.globalCompositeOperation = "source-over";
        px(x, y, c, 1); px(x + 1, y, c, 1); px(x, y + 1, c, 1); px(x + 1, y + 1, [255, 255, 255], 1);
      });
    };

    const draw = (now: number) => {
      const p = pose ?? (animate && !reduced ? IDLE[frame % IDLE.length] : "idle0");
      const blinking = now < blinkUntil;
      const poseIdx = POSE_INDEX[p];
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      if (facing === "left") {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      drawRunes(now);
      drawOrbits(now, false);
      drawAura(poseIdx, now);
      ctx.drawImage(sheet, poseIdx * FRAME, blinking ? FRAME : 0, FRAME, FRAME, 0, 0, FRAME * scale, FRAME * scale);
      drawHalo(poseIdx, now);
      drawOrbits(now, true);
      for (const sp of sparks) {
        ctx.globalAlpha = Math.max(0, sp.life);
        ctx.fillStyle = sp.color;
        ctx.fillRect(Math.round(sp.x) * scale, Math.round(sp.y) * scale, sp.size * scale, sp.size * scale);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    };

    const tick = (now: number) => {
      if (now - last > 250) {
        frame++;
        last = now;
      }
      if (now > nextBlink) {
        blinkUntil = now + 140;
        nextBlink = now + 2200 + Math.random() * 3000;
      }
      if (aura && Math.random() < aura.sparks) {
        const big = aura.id !== "legendary";
        sparks.push({
          x: 16 + Math.random() * 32,
          y: 18 + Math.random() * 42,
          vx: (Math.random() - 0.5) * 0.08,
          vy: -0.18 - Math.random() * (big ? 0.35 * aura.speed : 0.15),
          life: 1,
          size: big && Math.random() < 0.25 ? 2 : 1,
          color: aura.sparkColor(now),
        });
      }
      for (const sp of sparks) {
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.life -= 0.018;
      }
      while (sparks.length && sparks[0].life <= 0) sparks.shift();
      draw(now);
      raf = requestAnimationFrame(tick);
    };
    if (animate && !reduced) raf = requestAnimationFrame(tick);
    else draw(performance.now());
    return () => cancelAnimationFrame(raf);
  }, [sheet, scale, facing, animate, pose, gearKey]);

  const canvas = (
    <canvas
      ref={canvasRef}
      width={FRAME * scale}
      height={FRAME * scale}
      role="img"
      aria-label={label ?? "Your hero"}
      className={cn("pixelated", className)}
      style={{ width: FRAME * scale, height: FRAME * scale }}
    />
  );
  // LASAUGE! "Wife Aggro" ring (cosmetic): a swirl of pink hearts around the hero
  if (!String(gear.ring ?? "").endsWith("@wife-aggro")) return canvas;
  return (
    <span className="relative inline-block" style={{ width: FRAME * scale, height: FRAME * scale }}>
      {canvas}
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          aria-hidden
          className="wife-heart pointer-events-none absolute"
          style={{ left: `${44 + 18 * Math.cos(i * 1.256)}%`, top: `${66 + 14 * Math.sin(i * 1.256)}%`, fontSize: Math.max(8, scale * 4), animationDelay: `${i * 0.4}s` }}
        >
          💗
        </span>
      ))}
    </span>
  );
}
