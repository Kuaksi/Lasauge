"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { HeroSummary } from "@/lib/server/character";

interface GameCtx {
  hero: HeroSummary;
  refresh: () => Promise<void>;
  /** Client timestamp when `hero` was fetched (for countdowns). */
  fetchedAt: number;
}

const Ctx = createContext<GameCtx | null>(null);

export function GameProvider({ initial, children }: { initial: HeroSummary; children: ReactNode }) {
  const [hero, setHero] = useState(initial);
  const [fetchedAt, setFetchedAt] = useState(() => Date.now());
  const refresh = useCallback(async () => {
    const res = await fetch("/api/me", { cache: "no-store" });
    if (res.ok) {
      setHero((await res.json()) as HeroSummary);
      setFetchedAt(Date.now());
    }
  }, []);
  useEffect(() => {
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);
  return <Ctx.Provider value={{ hero, refresh, fetchedAt }}>{children}</Ctx.Provider>;
}

export function useGame(): GameCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useGame outside GameProvider");
  return c;
}

/** The game shell's context when there is one (the character creator also runs outside it). */
export function useMaybeGame(): GameCtx | null {
  return useContext(Ctx);
}
