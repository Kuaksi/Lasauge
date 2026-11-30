"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Hero walking in a side-on scene: hold ←/→ (or A/D) on PC, or tap the floor to walk there. Side view while
 * moving, front view when standing still. Returns scene-pixel positions for the hero and a trailing pet.
 */
export function useWalk(opts: { start: number; min: number; max: number; speed?: number }) {
  const WALK = { min: opts.min, max: opts.max, speed: opts.speed ?? 46 };
  const [x, setX] = useState<number>(opts.start);
  /** the pet trails behind the hero, smoothed in the same animation frame (no CSS transition = no stutter) */
  const [petX, setPetX] = useState<number>(opts.start - 28);
  const pet = useRef<number>(opts.start - 28);
  const face = useRef<"left" | "right">("right");
  const [facing, setFacing] = useState<"left" | "right">("right");
  const [moving, setMoving] = useState(false);
  const target = useRef<number | null>(null);
  const keys = useRef({ left: false, right: false });
  const pos = useRef<number>(opts.start);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.current.left = true;
      else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.current.right = true;
      else return;
      target.current = null;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.current.left = false;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.current.right = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let dir = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0);
      if (!dir && target.current !== null) {
        const d = target.current - pos.current;
        if (Math.abs(d) < 1) target.current = null;
        else dir = Math.sign(d);
      }
      if (dir) {
        pos.current = Math.max(WALK.min, Math.min(WALK.max, pos.current + dir * WALK.speed * dt));
        setX(Math.round(pos.current * 4) / 4);
        setFacing(dir < 0 ? "left" : "right");
        face.current = dir < 0 ? "left" : "right";
      }
      const want = pos.current + (face.current === "right" ? -26 : 26);
      const next = pet.current + (want - pet.current) * Math.min(1, dt * 5);
      if (Math.abs(next - pet.current) > 0.01) {
        pet.current = next;
        setPetX(Math.round(next * 4) / 4);
      }
      setMoving(!!dir);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const walkTo = (sceneX: number) => {
    target.current = Math.max(WALK.min, Math.min(WALK.max, sceneX));
  };
  return { x, petX, facing, moving, walkTo };
}
