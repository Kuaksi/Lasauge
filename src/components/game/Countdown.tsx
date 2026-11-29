"use client";
import { useEffect, useState } from "react";

export function formatHms(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return [h, m, sec].map((n) => String(n).padStart(2, "0")).join(":");
}

/** Counts down to the next daily reset; calls onDone once when it hits zero. */
export function Countdown({ msUntil, fetchedAt, onDone, className }: { msUntil: number; fetchedAt: number; onDone?: () => void; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, []);
  const left = msUntil - (now - fetchedAt);
  useEffect(() => {
    if (left <= 0) onDone?.();
  }, [left <= 0]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <time className={className} aria-label={`Next reset in ${formatHms(left)}`} suppressHydrationWarning>
      {formatHms(left)}
    </time>
  );
}
