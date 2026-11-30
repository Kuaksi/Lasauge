"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { playLoot } from "@/lib/client/sfx";

/**
 * Full-screen "LASAUGE!" celebration: white flash, screen shake, spinning golden rays, confetti rain,
 * a giant bouncing title and the item's name. Tap anywhere (or wait) to close.
 */
export function LasaugeCelebration({ itemName, onDone }: { itemName: string; onDone?: () => void }) {
  const [open, setOpen] = useState(true);
  const [confetti] = useState(() =>
    Array.from({ length: 90 }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 1.8,
      dur: 2.2 + Math.random() * 2,
      size: 6 + Math.random() * 8,
      color: ["#ffd700", "#ff5cf0", "#5cf0ff", "#73cd4b", "#ffffff", "#ff4d6a", "#1ea7e1"][i % 7],
      spin: Math.random() * 720 - 360,
    })),
  );
  useEffect(() => {
    playLoot("lasauge");
    const again = setTimeout(() => playLoot("lasauge"), 700);
    document.documentElement.classList.add("lasauge-shake");
    const unshake = setTimeout(() => document.documentElement.classList.remove("lasauge-shake"), 900);
    const auto = setTimeout(() => setOpen(false), 7000);
    return () => {
      clearTimeout(again);
      clearTimeout(unshake);
      clearTimeout(auto);
      document.documentElement.classList.remove("lasauge-shake");
    };
  }, []);
  useEffect(() => {
    if (!open) onDone?.();
  }, [open, onDone]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div role="alertdialog" aria-label={`LASAUGE! You found ${itemName}`} className="lasauge-overlay" onClick={() => setOpen(false)}>
      <div className="lasauge-flash" aria-hidden />
      <div className="lasauge-rays" aria-hidden />
      {confetti.map((c, i) => (
        <span
          key={i}
          aria-hidden
          className="lasauge-confetti"
          style={{ left: `${c.left}%`, width: c.size, height: c.size * 0.6, background: c.color, animationDelay: `${c.delay}s`, animationDuration: `${c.dur}s`, ["--spin" as string]: `${c.spin}deg` }}
        />
      ))}
      <div className="relative z-10 flex flex-col items-center gap-3 px-4 text-center">
        <p className="lasauge-title">LASAUGE!</p>
        <p className="lasauge-sub">You found</p>
        <p className="lasauge-item">{itemName}</p>
        <p className="mt-4 text-[13px] text-white/80">Tap to continue</p>
      </div>
    </div>,
    document.body,
  );
}
