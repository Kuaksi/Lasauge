"use client";
import { useEffect, useRef, useState } from "react";
import type { Appearance } from "@/lib/character/appearance";
import type { ClassId } from "@/lib/character/classes";
import { prefersReducedMotion } from "@/lib/client/prefs";
import { composeHero } from "@/lib/client/hero-compositor";
import { TIER_BY_ID, TIER_RANK } from "@/lib/game/config";
import { FRAME, POSE_INDEX, type EquippedTiers, type PoseName } from "@/lib/sprites/hero-manifest";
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
}

const IDLE: PoseName[] = ["idle0", "idle1", "idle2", "idle3"];

interface Spark { x: number; y: number; vy: number; life: number; color: string }

/** Animated, layered hero render (breathing + blinking + gear glow). */
export function PaperDoll({ appearance, cls, gear = {}, scale = 4, facing = "right", animate = true, pose, className, label }: PaperDollProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [sheet, setSheet] = useState<HTMLCanvasElement | null>(null);
  const gearKey = JSON.stringify(gear);

  useEffect(() => {
    let alive = true;
    composeHero({ appearance, cls, gear: JSON.parse(gearKey) as EquippedTiers })
      .then((s) => alive && setSheet(s))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [appearance, cls, gearKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sheet) return;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    const reduced = prefersReducedMotion();
    const glowTiers = (Object.values(JSON.parse(gearKey) as EquippedTiers).filter(Boolean) as (keyof typeof TIER_RANK)[]).filter((t) => TIER_RANK[t] >= 4);
    const sparks: Spark[] = [];
    let frame = 0;
    let blinkUntil = 0;
    let nextBlink = performance.now() + 1500 + Math.random() * 2500;
    let raf = 0;
    let last = 0;

    const draw = (now: number) => {
      const p = pose ?? (animate && !reduced ? IDLE[frame % IDLE.length] : "idle0");
      const blinking = now < blinkUntil;
      const sx = POSE_INDEX[p] * FRAME;
      const sy = blinking ? FRAME : 0;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      if (facing === "left") {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(sheet, sx, sy, FRAME, FRAME, 0, 0, FRAME * scale, FRAME * scale);
      for (const s of sparks) {
        ctx.globalAlpha = Math.max(0, s.life);
        ctx.fillStyle = s.color;
        ctx.fillRect(Math.round(s.x) * scale, Math.round(s.y) * scale, scale, scale);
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
      if (glowTiers.length && !reduced && Math.random() < 0.25) {
        const t = glowTiers[Math.floor(Math.random() * glowTiers.length)];
        sparks.push({ x: 14 + Math.random() * 20, y: 18 + Math.random() * 26, vy: -0.15 - Math.random() * 0.2, life: 1, color: t === "mythic" ? `hsl(${(now / 8) % 360} 100% 70%)` : TIER_BY_ID[t].color });
      }
      for (const s of sparks) {
        s.y += s.vy;
        s.life -= 0.02;
      }
      while (sparks.length && sparks[0].life <= 0) sparks.shift();
      draw(now);
      raf = requestAnimationFrame(tick);
    };
    if (animate && !reduced) raf = requestAnimationFrame(tick);
    else draw(performance.now());
    return () => cancelAnimationFrame(raf);
  }, [sheet, scale, facing, animate, pose, gearKey]);

  return (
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
}
