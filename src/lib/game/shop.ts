/**
 * Shop collection drops: a new collection every 2 weeks, unlocking at the daily reset (00:00 Eastern) of its day.
 * Collections without a date are on sale already. Once a collection drops it stays in the shop.
 */
import { dayKeyFor, startOfDay } from "@/lib/time/day";

export const SHOP_DROPS: Record<string, string> = {
  Transformers: "2026-12-17",
  "Pokémon": "2026-12-31",
};

/** The instant a collection goes on sale, or null if it's always been on sale. */
export function dropsAt(set: string): Date | null {
  const day = SHOP_DROPS[set];
  return day ? startOfDay(day) : null;
}

export function isDropped(set: string, now: Date = new Date()): boolean {
  const day = SHOP_DROPS[set];
  return !day || dayKeyFor(now) >= day;
}
