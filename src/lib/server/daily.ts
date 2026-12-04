import "server-only";
import { addDays } from "@/lib/time/day";
import { TRIVIA, type Slot } from "@/lib/game/config";
import { selectDailyQuestions, slotOrderFor } from "@/lib/trivia/daily-select";
import { db } from "./db";

export interface DailySetInfo {
  dayKey: string;
  questionIds: string[];
  slotOrder: Slot[];
}

/**
 * Get (or lazily create) the 5-question set for a day. Idempotent and race-safe: the row is
 * keyed by dayKey and inserted with ON CONFLICT DO NOTHING, so concurrent callers converge.
 */
export async function ensureDailySet(dayKey: string): Promise<DailySetInfo> {
  const existing = await db.dailySet.findUnique({ where: { dayKey } });
  if (existing) return { dayKey, questionIds: existing.questionIds, slotOrder: existing.slotOrder as Slot[] };

  const candidates = await db.question.findMany({
    where: { active: true, answers: { some: {} } },
    select: { id: true, category: true, shuffleKey: true, lastUsedDay: true, grade: true },
  });
  // Never consider usage from today or later (a pre-warmed future set shouldn't block itself).
  const eligible = candidates.map((c) => ({ ...c, lastUsedDay: c.lastUsedDay && c.lastUsedDay >= dayKey ? null : c.lastUsedDay }));
  const ids = selectDailyQuestions(eligible, dayKey, TRIVIA.questionsPerDay, TRIVIA.reuseCooldownDays);
  if (ids.length < TRIVIA.questionsPerDay) throw new Error(`Question pool too small for ${dayKey}: got ${ids.length}`);
  const slotOrder = slotOrderFor(dayKey);

  await db.$transaction(async (tx) => {
    const inserted = await tx.$executeRaw`
      INSERT INTO "DailySet" ("dayKey", "questionIds", "slotOrder", "createdAt")
      VALUES (${dayKey}, ${ids}, ${slotOrder}, now())
      ON CONFLICT ("dayKey") DO NOTHING`;
    if (inserted > 0) await tx.question.updateMany({ where: { id: { in: ids } }, data: { lastUsedDay: dayKey } });
  });
  const row = await db.dailySet.findUniqueOrThrow({ where: { dayKey } });
  return { dayKey, questionIds: row.questionIds, slotOrder: row.slotOrder as Slot[] };
}

export function yesterdayOf(dayKey: string) {
  return addDays(dayKey, -1);
}
