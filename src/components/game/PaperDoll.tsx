"use client";
import { useEffect, useRef, useState } from "react";
import type { Appearance } from "@/lib/character/appearance";
import type { ClassId } from "@/lib/character/classes";
import { prefersReducedMotion } from "@/lib/client/prefs";
import { composeHero } from "@/lib/client/hero-compositor";
import { TIER_BY_ID } from "@/lib/game/config";
import { FRAME, POSE_INDEX, gearTier, type EquippedTiers, type HeroView, type PoseName } from "@/lib/sprites/hero-manifest";
import { cn } from "@/components/ui";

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

interface Spark { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }

/** Distance-to-silhouette rings (1..3 px) for each pose frame of a composited sheet. */
function silhouetteRings(sheet: HTMLCanvasElement): Uint8Array[] {
  const ctx = sheet.getContext("2d", { willReadFrequently: true })!;
  const out: Uint8Array[] = [];
  const frames = sheet.width / FRAME;
  for (let f = 0; f < frames; f++) {
    const d = ctx.getImageData(f * FRAME, 0, FRAME, FRAME).data;
    const dist = new Uint8Array(FRAME * FRAME).fill(255);
    for (let i = 0; i < FRAME * FRAME; i++) if (d[i * 4 + 3] > 0) dist[i] = 0;
    for (let r = 1; r <= 3; r++)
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

/**
 * Aura from equipped gear: Legendary = gold glow, Mythic = rainbow flame aura. LASAUGE! cosmetics give no aura,
 * except the Wife Aggro ring: the full rainbow aura.
 */
export function auraFor(gear: EquippedTiers) {
  const tiers = Object.values(gear).map((k) => gearTier(k!));
  if (String(gear.ring ?? "").endsWith("@wife-aggro")) return { kind: "mythic" as const, radius: 3, runes: true, sparks: 0.8, wife: true };
  const mythic = tiers.filter((t) => t === "mythic").length;
  const legendary = tiers.filter((t) => t === "legendary").length;
  if (mythic > 0) return { kind: "mythic" as const, radius: Math.min(3, 1 + Math.floor(mythic / 2)), runes: mythic >= 3, sparks: 0.35 + mythic * 0.08 };
  if (legendary > 0) return { kind: "legendary" as const, radius: legendary >= 3 ? 2 : 1, runes: false, sparks: 0.15 + legendary * 0.05 };
  return null;
}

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
    const rings = aura ? silhouetteRings(sheet) : null;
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

    const hsl = (h: number, l = 60): [number, number, number] => {
      const c = (1 - Math.abs((2 * l) / 100 - 1)) * 1;
      const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
      const m = l / 100 - c / 2;
      const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
      return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
    };

    const drawAura = (poseIdx: number, now: number) => {
      if (!aura || !rings) return;
      const dist = rings[poseIdx];
      const d = auraImg.data;
      const t = reduced ? 0 : now;
      for (let y = 0; y < FRAME; y++)
        for (let x = 0; x < FRAME; x++) {
          const i = y * FRAME + x;
          const r = dist[i];
          const o = i * 4;
          if (r === 0 || r > aura.radius) {
            d[o + 3] = 0;
            continue;
          }
          // flames flicker upward: phase depends on y and time
          const flick = 0.55 + 0.45 * Math.sin(t / 110 + y * 0.9 + x * 0.35);
          const alpha = (1 - (r - 1) / (aura.radius + 0.5)) * flick;
          const [cr, cg, cb] = aura.kind === "mythic" ? hsl((t / 6 + y * 9 + x * 2) % 360, 62) : [255, 190 + 40 * flick, 70];
          d[o] = cr;
          d[o + 1] = cg;
          d[o + 2] = cb;
          d[o + 3] = Math.max(0, Math.min(255, alpha * 230));
        }
      actx.putImageData(auraImg, 0, 0);
      ctx.drawImage(auraCanvas, 0, 0, FRAME * scale, FRAME * scale);
    };

    const drawRunes = (now: number) => {
      if (!aura?.runes) return;
      const t = reduced ? 0 : now / 900;
      const cx = 32, cy = 60, rx = 20, ry = 3.2;
      for (let k = 0; k < 28; k++) {
        const a = (k / 28) * Math.PI * 2 + t;
        if (k % 4 === 3) continue;
        const [r, g, b] = hsl(((k * 360) / 28 + now / 10) % 360, 65);
        ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${k % 2 ? 0.95 : 0.6})`;
        ctx.fillRect(Math.round(cx + Math.cos(a) * rx) * scale, Math.round(cy + Math.sin(a) * ry) * scale, scale, scale);
      }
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
      drawAura(poseIdx, now);
      ctx.drawImage(sheet, poseIdx * FRAME, blinking ? FRAME : 0, FRAME, FRAME, 0, 0, FRAME * scale, FRAME * scale);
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
        const mythic = aura.kind === "mythic";
        sparks.push({
          x: 16 + Math.random() * 32,
          y: 18 + Math.random() * 42,
          vx: (Math.random() - 0.5) * 0.08,
          vy: -0.18 - Math.random() * (mythic ? 0.35 : 0.2),
          life: 1,
          size: mythic && Math.random() < 0.25 ? 2 : 1,
          color: mythic ? `hsl(${(now / 6 + Math.random() * 120) % 360} 100% 70%)` : Math.random() < 0.5 ? TIER_BY_ID.legendary.color : "#fff3b0",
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
