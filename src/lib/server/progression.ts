import "server-only";
import { PROGRESSION, STREAK } from "@/lib/game/config";

/** Apply XP and resolve level-ups. Returns the new level/xp and how many levels were gained. */
export function applyXp(level: number, xp: number, gained: number): { level: number; xp: number; levelsGained: number } {
  let l = level;
  let x = xp + Math.max(0, Math.round(gained));
  let levelsGained = 0;
  while (l < PROGRESSION.maxLevel && x >= PROGRESSION.xpToNext(l)) {
    x -= PROGRESSION.xpToNext(l);
    l++;
    levelsGained++;
  }
  if (l >= PROGRESSION.maxLevel) x = 0;
  return { level: l, xp: x, levelsGained };
}

/** Streak after finishing today's run. */
export function nextStreak(prevStreak: number, lastRunDay: string | null, today: string, yesterday: string): number {
  if (lastRunDay === today) return prevStreak;
  if (lastRunDay === yesterday) return prevStreak + 1;
  return 1;
}

export function streakMilestone(streak: number): { essence: number; title: string | null } | null {
  if (streak <= 0 || streak % STREAK.milestoneEvery !== 0) return null;
  const title = STREAK.titles.find((t) => t.days === streak)?.title ?? null;
  return { essence: STREAK.milestoneEssence * Math.min(5, streak / STREAK.milestoneEvery), title };
}
