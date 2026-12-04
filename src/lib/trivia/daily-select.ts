import { createHmac } from "node:crypto";
import { TRIVIA, TRIVIA_SLOTS, type Slot } from "@/lib/game/config";
import { daysBetween } from "@/lib/time/day";

export interface Candidate {
  id: string;
  category: string;
  shuffleKey: string;
  lastUsedDay: string | null;
  /** school grade 1–10 (null for old questions) */
  grade?: number | null;
}

/** The day ramps up: question 1 is for little kids, the last one is high-school level. */
export function gradeBandsFor(count: number): [number, number][] {
  return Array.from({ length: count }, (_, i) => {
    const mid = 1 + Math.round((i * 9) / Math.max(1, count - 1));
    return [Math.max(1, mid - 1), Math.min(10, mid + 1)] as [number, number];
  });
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
  // first try: one question per grade band (easy → hard), distinct subjects
  const graded = candidates.some((c) => c.grade);
  if (graded) {
    for (const [lo, hi] of gradeBandsFor(count)) {
      const c = ordered.find((x) => fresh(x) && !picked.includes(x) && !cats.has(x.category) && x.grade != null && x.grade >= lo && x.grade <= hi);
      if (c) {
        picked.push(c);
        cats.add(c.category);
      }
    }
  }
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
  // easiest first
  if (graded) picked.sort((a, b) => (a.grade ?? 99) - (b.grade ?? 99));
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
