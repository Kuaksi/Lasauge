/**
 * Dev only: wipe today's daily quest so it can be played again with a fresh question set.
 * Gear, XP and pets already earned are kept. Usage: pnpm dev:reset-day
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { addDays, dayKeyFor } from "../src/lib/time/day";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
(async () => {
  const dayKey = dayKeyFor();
  const set = await db.dailySet.findUnique({ where: { dayKey } });
  const runs = await db.run.deleteMany({ where: { dayKey } });
  await db.answerDailyCount.deleteMany({ where: { dayKey } });
  await db.answerAppeal.deleteMany({ where: { dayKey } });
  if (set) {
    await db.question.updateMany({ where: { id: { in: set.questionIds }, lastUsedDay: dayKey }, data: { lastUsedDay: null } });
    await db.dailySet.delete({ where: { dayKey } });
  }
  // Undo today's streak tick so finishing again doesn't break or double it.
  await db.character.updateMany({ where: { lastRunDay: dayKey, streak: { gt: 0 } }, data: { lastRunDay: addDays(dayKey, -1), streak: { decrement: 1 } } });
  console.log(`reset ${dayKey}: removed ${runs.count} run(s); a new question set is picked on the next visit`);
  await db.$disconnect();
})();
