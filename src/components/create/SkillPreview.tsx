"use client";
import { useEffect, useRef } from "react";
import type { ClassId } from "@/lib/character/classes";
import { prefersReducedMotion } from "@/lib/client/prefs";

/** Tiny looping pixel animation of a class's signature skill. */
export function SkillPreview({ cls, width = 132, height = 56 }: { cls: ClassId; width?: number; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const S = 3;
    const W = Math.floor(width / S), H = Math.floor(height / S);
    let t = 0;
    let raf = 0;
    const px = (x: number, y: number, c: string, w = 1, h = 1) => {
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(x) * S, Math.round(y) * S, w * S, h * S);
    };
    const target = (hit: boolean) => {
      px(W - 9, H - 12, hit ? "#ffffff" : "#7a4a8a", 6, 9);
      px(W - 8, H - 10, "#1d2224");
      px(W - 5, H - 10, "#1d2224");
    };
    const frame = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      px(0, H - 2, "#3a3448", W, 2);
      const k = t % 60;
      const hit = k > 38 && k < 46;
      target(hit);
      px(4, H - 11, "#dde5e8", 4, 9);
      switch (cls) {
        case "wizard": {
          if (k < 40) {
            const x = 9 + (k / 40) * (W - 20), y = H - 9 - Math.sin((k / 40) * Math.PI) * 6;
            px(x, y, "#ff7a1f", 3, 3);
            px(x + 1, y + 1, "#fff3c4");
            px(x - 2, y + 1, "#ff4d5e", 2, 1);
          } else if (k < 52) for (let i = 0; i < 8; i++) px(W - 7 + Math.cos(i + k) * (k - 38) * 0.6, H - 8 + Math.sin(i + k) * (k - 38) * 0.6, i % 2 ? "#ff7a1f" : "#ffe066");
          break;
        }
        case "rogue": {
          const x = k < 30 ? 9 + (k / 30) * (W - 22) : W - 13;
          px(x, H - 11, "#9b5ce6", 4, 9);
          if (k > 32 && k < 46) for (let i = 0; i < 5; i++) px(W - 10 + i, H - 12 + i * 2, "#dfe6f0");
          if (k > 44) for (let i = 0; i < 3; i++) px(W - 8 + i * 2, H - 14 - ((k - 44) % 6), "#3fd35c");
          break;
        }
        case "warrior": {
          const x = k < 30 ? 9 + (k / 30) * (W - 24) : W - 15;
          px(x, H - 12, "#b4bccb", 5, 10);
          px(x + 5, H - 11, "#d6453c", 2, 7);
          if (k > 30 && k < 46) for (let i = 0; i < 7; i++) px(W - 12 + Math.cos(-1.2 + i * 0.35) * 6, H - 8 + Math.sin(-1.2 + i * 0.35) * 6, "#ffffff");
          break;
        }
        case "shaman": {
          if (k > 20 && k < 50) {
            let x = 9, y = H - 9;
            for (let i = 0; i < 10; i++) {
              const nx = 9 + ((i + 1) / 10) * (W - 18), ny = H - 9 + (((i * 7 + k) % 5) - 2);
              ctx.strokeStyle = "#8fd3ff";
              ctx.lineWidth = S;
              ctx.beginPath();
              ctx.moveTo(x * S, y * S);
              ctx.lineTo(nx * S, ny * S);
              ctx.stroke();
              x = nx;
              y = ny;
            }
          }
          px(12, H - 8, "#1d2224", 2, 6);
          px(11, H - 10, "#3fbfa0", 4, 3);
          if (k % 20 < 10) px(5, H - 15 - ((k % 20) / 3), "#3fd35c", 2, 2);
          break;
        }
        case "hunter": {
          const x = 10 + (k / 40) * (W - 20);
          if (k < 40) {
            px(x, H - 8, "#c9a26b", 5, 1);
            px(x + 5, H - 9, "#b4bccb", 1, 3);
          }
          const wx = k < 40 ? 8 + (k / 40) * (W - 28) : W - 20;
          px(wx, H - 6, "#8a8f9c", 6, 3);
          px(wx + 5, H - 8, "#8a8f9c", 3, 3);
          px(wx + 1, H - 3, "#57534a", 1, 1);
          px(wx + 4, H - 3, "#57534a", 1, 1);
          break;
        }
      }
      t++;
      raf = requestAnimationFrame(frame);
    };
    if (prefersReducedMotion()) {
      t = 20;
      frame();
      cancelAnimationFrame(raf);
    } else raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [cls, width, height]);
  return <canvas ref={ref} width={width} height={height} className="pixelated" aria-hidden />;
}
