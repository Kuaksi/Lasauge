import { createHmac } from "node:crypto";
import { TRIVIA, TRIVIA_SLOTS, type Slot } from "@/lib/game/config";
import { daysBetween } from "@/lib/time/day";

export interface Candidate {
  id: string;
  category: string;
  shuffleKey: string;
  lastUsedDay: string | null;
}

/**
 * Walk the pool in its fixed secret-shuffle order and take the first `count` questions that
 * (a) weren't used in the last `cooldownDays` and (b) are from distinct categories.
 * If the cooldown leaves too few, fall back to least-recently-used questions (still distinct categories).
 */
export function selectDailyQuestions(candidates: Candidate[], dayKey: string, count: number = TRIVIA.questionsPerDay, cooldownDays: number = TRIVIA.reuseCooldownDays): string[] {
  const ordered = [...candidates].sort((a, b) => (a.shuffleKey < b.shuffleKey ? -1 : a.shuffleKey > b.shuffleKey ? 1 : a.id.localeCompare(b.id)));
  const fresh = (c: Candidate) => !c.lastUsedDay || daysBetween(c.lastUsedDay, dayKey) >= cooldownDays;
  const picked: Candidate[] = [];
  const cats = new Set<string>();
  const take = (list: Candidate[]) => {
    for (const c of list) {
      if (picked.length >= count) break;
      if (cats.has(c.category) || picked.includes(c)) continue;
      picked.push(c);
      cats.add(c.category);
    }
  };
  take(ordered.filter(fresh));
  if (picked.length < count) {
    const byAge = ordered.filter((c) => !fresh(c)).sort((a, b) => (a.lastUsedDay ?? "").localeCompare(b.lastUsedDay ?? ""));
    take(byAge);
  }
  if (picked.length < count) {
    // Tiny pools (dev/tests): allow repeated categories rather than failing.
    for (const c of ordered) {
      if (picked.length >= count) break;
      if (!picked.includes(c)) picked.push(c);
    }
  }
  return picked.map((c) => c.id);
}

/** Deterministic per-day shuffle of the 5 slots (so Weapon isn't always question 1). */
export function slotOrderFor(dayKey: string, secret = process.env.DAILY_SEED_SECRET ?? "dev-daily-seed"): Slot[] {
  const h = createHmac("sha256", secret).update(`slots:${dayKey}`).digest();
  const slots: Slot[] = [...TRIVIA_SLOTS];
  for (let i = slots.length - 1; i > 0; i--) {
    const j = h[i] % (i + 1);
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  return slots;
}
