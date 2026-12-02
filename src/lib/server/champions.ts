import "server-only";
import { FUNNY_COSMETICS } from "@/lib/gear/uniques";
import { addDays, dayKeyFor } from "@/lib/time/day";
import { db } from "./db";
import { grantTitle } from "./raid";

export const CHAMPION_TITLE = "👑 Daily Champion";
const mailKey = (day: string) => `daily-champion-${day}`;

/** Who finished #1 on a day's leaderboard (best score, earliest finish breaks ties). */
export async function dailyWinner(dayKey: string) {
  const rows = await db.$queryRaw<{ characterId: string; score: number }[]>`
    SELECT r."characterId", GREATEST(r."finalScore", r."totalScore")::int AS score FROM "Run" r
    JOIN "Character" c ON c.id = r."characterId" JOIN "user" u ON u.id = c."userId"
    WHERE r."dayKey" = ${dayKey} AND r."finishedAt" IS NOT NULL
    ORDER BY GREATEST(r."finalScore", r."totalScore") DESC, r."finishedAt" ASC LIMIT 1`;
  return rows[0] ?? null;
}

/** A funny cosmetic this hero doesn't own and hasn't already got waiting in the mailbox (null when they have them all). */
async function pickFunny(characterId: string, rand: () => number) {
  const owned = new Set((await db.item.findMany({ where: { characterId, tier: "lasauge" }, select: { baseType: true } })).map((i) => i.baseType));
  for (const m of await db.mail.findMany({ where: { characterId, claimedAt: null }, select: { attachment: true } })) {
    for (const id of (m.attachment as { ids?: string[] } | null)?.ids ?? []) owned.add(id);
  }
  const left = FUNNY_COSMETICS.filter((c) => !owned.has(c.id));
  return left.length ? left[Math.floor(rand() * left.length)] : null;
}

/**
 * Send each finished day's #1 a letter with a random funny cosmetic and the Daily Champion title.
 * Idempotent (one letter per day); also catches up on earlier days that never got one.
 */
export async function awardDailyChampions(now = new Date(), opts: { lookbackDays?: number; rand?: () => number } = {}) {
  const today = dayKeyFor(now);
  const from = addDays(today, -(opts.lookbackDays ?? 60));
  const days = (await db.run.findMany({ where: { dayKey: { gte: from, lt: today }, finishedAt: { not: null } }, distinct: ["dayKey"], select: { dayKey: true }, orderBy: { dayKey: "asc" } })).map((r) => r.dayKey);
  const sent: { day: string; name: string; prize: string | null }[] = [];
  for (const day of days) {
    if (await db.mail.findFirst({ where: { key: mailKey(day) }, select: { id: true } })) continue;
    const win = await dailyWinner(day);
    if (!win) continue;
    const hero = await db.character.findUnique({ where: { id: win.characterId }, select: { id: true, name: true } });
    if (!hero) continue;
    const prize = await pickFunny(hero.id, opts.rand ?? Math.random);
    await db.$transaction(async (tx) => {
      await tx.mail.create({
        data: {
          characterId: hero.id,
          key: mailKey(day),
          from: "The Lasauge crew",
          subject: `👑 You were #1 on ${day}!`,
          body: `${hero.name},\n\nYou finished FIRST on the daily leaderboard on ${day} with ${win.score} points. The whole town bows (and giggles).\n\n${prize ? `Your prize: the ${prize.name}. It's a cosmetic: wear it from the ✨ Cosmetics tab in your Bag, it doesn't change your stats.` : "You already own every silly prize we have, so here's a Legendary item instead."}\n\nYou also get the title "${CHAMPION_TITLE}".\n\n— Lasauge`,
          attachment: prize ? { kind: "cosmetics", set: "Daily Champion", ids: [prize.id] } : { kind: "item", tier: "legendary" },
        },
      });
      await grantTitle(tx, hero.id, CHAMPION_TITLE);
    });
    sent.push({ day, name: hero.name, prize: prize?.id ?? null });
  }
  return sent;
}
