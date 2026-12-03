"use client";
import { useEffect, useRef, useState } from "react";

const R = 46;

/** On-screen joystick for phones: drag the knob; reports a direction vector with length 0–1. */
export function Joystick({ onMove }: { onMove: (v: { x: number; y: number }) => void }) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const id = useRef<number | null>(null);

  function update(e: React.PointerEvent) {
    const r = base.current!.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > R) {
      dx = (dx / d) * R;
      dy = (dy / d) * R;
    }
    setKnob({ x: dx, y: dy });
    const m = Math.min(1, d / R);
    // small dead zone, then full speed almost at once (as fast as tap-to-walk): a short ramp keeps tiny nudges gentle
    const k = m < 0.12 ? 0 : Math.min(1, (m - 0.12) / 0.18);
    onMove(d ? { x: (dx / Math.max(d, 1e-6)) * k, y: (dy / Math.max(d, 1e-6)) * k } : { x: 0, y: 0 });
  }
  function release() {
    id.current = null;
    setKnob({ x: 0, y: 0 });
    onMove({ x: 0, y: 0 });
  }
  // let go when the page loses focus or changes mid-drag (the finger lifts on another screen)
  const releaseRef = useRef(release);
  useEffect(() => {
    releaseRef.current = release;
  });
  useEffect(() => {
    const off = () => releaseRef.current();
    const vis = () => document.visibilityState !== "visible" && off();
    window.addEventListener("blur", off);
    window.addEventListener("pagehide", off);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("blur", off);
      window.removeEventListener("pagehide", off);
      document.removeEventListener("visibilitychange", vis);
      off();
    };
  }, []);

  return (
    <div
      ref={base}
      aria-hidden
      data-no-walk
      onPointerDown={(e) => {
        e.stopPropagation();
        id.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => id.current === e.pointerId && update(e)}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      className="absolute bottom-4 left-4 z-[1000] h-[128px] w-[128px] touch-none select-none rounded-full border-4 border-white/40 bg-black/30 backdrop-blur-[2px]"
    >
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-14 w-14 rounded-full border-4 border-[#1d2224] bg-gradient-to-b from-[#f4ecd8] to-[#c9bfa6] shadow-[0_3px_0_#1d2224]"
        style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
      />
    </div>
  );
}
