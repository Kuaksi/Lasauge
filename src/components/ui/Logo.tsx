"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";

/** The pixel-art LASAUGE logo (wordmark with the Nicaragua-flag sword); falls back to text until the art exists. */
export function Logo({ scale = 2, className }: { scale?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed)
    return <span className={`font-pixel text-gold-300 [text-shadow:3px_3px_0_#1d2224] ${className ?? ""}`} style={{ fontSize: 22 * scale }}>LASAUGE</span>;
  return (
    <img
      src="/sprites/ui/logo.png"
      alt="Lasauge"
      onError={() => setFailed(true)}
      className={`pixelated ${className ?? ""}`}
      style={{ height: "auto", width: `calc(var(--logo-w, 160px) * ${scale})` }}
      draggable={false}
    />
  );
}
