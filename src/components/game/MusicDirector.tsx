"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { setRouteMusic, unlockMusic, type MusicTrack } from "@/lib/client/sfx";

/** Music everywhere in the game: calm in town and menus, intense in fights, hardest in live fights. */
export function trackFor(path: string): MusicTrack {
  if (/^\/(arena\/live|raid\/night)\//.test(path)) return "live";
  if (/^\/(battle\/\d+|raid\/fight)/.test(path)) return "battle";
  return "hub";
}

export function MusicDirector() {
  const path = usePathname();
  useEffect(() => {
    unlockMusic();
  }, []);
  useEffect(() => {
    setRouteMusic(trackFor(path));
  }, [path]);
  return null;
}
