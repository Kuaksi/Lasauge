"use client";
import { useSyncExternalStore } from "react";

/** Live window height (CSS px); 800 on the server. */
export function useViewportHeight() {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("resize", cb);
      return () => window.removeEventListener("resize", cb);
    },
    () => window.innerHeight,
    () => 800,
  );
}

/** Scene scale for phones: fill the height left after the HUD, tab bar and `reserved` px, within [min, max]. */
export function fillScale(viewportH: number, sceneH: number, reserved: number, min = 4, max = 9) {
  return Math.max(min, Math.min(max, (viewportH - 160 - reserved) / sceneH));
}
