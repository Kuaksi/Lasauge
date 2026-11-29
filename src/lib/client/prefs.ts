"use client";
import { useSyncExternalStore } from "react";

/** Player preferences remembered in localStorage (sound mute, reduced motion). */
export interface Prefs {
  muted: boolean;
  musicMuted: boolean;
  reducedMotion: boolean;
}
const KEY = "lasauge:prefs";
const DEFAULTS: Prefs = { muted: false, musicMuted: false, reducedMotion: false };
const listeners = new Set<() => void>();
let cache: Prefs | null = null;

function read(): Prefs {
  if (cache) return cache;
  try {
    cache = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    cache = { ...DEFAULTS };
  }
  return cache!;
}

export function getPrefs(): Prefs {
  if (typeof window === "undefined") return DEFAULTS;
  return read();
}

export function setPrefs(patch: Partial<Prefs>) {
  cache = { ...read(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {}
  applyMotionAttr();
  listeners.forEach((l) => l());
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return getPrefs().reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function applyMotionAttr() {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.reducedMotion = String(getPrefs().reducedMotion);
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getPrefs,
    () => DEFAULTS,
  );
}
