import "server-only";
import { LASAUGE_BY_ID } from "@/lib/gear/uniques";
import { dailyThemeFor } from "@/lib/raid/config";
import { db } from "./db";

/**
 * Daily-raid make-good: on a themed day with a quest gift, everyone who finishes that day's quest gets the day's
 * cosmetic piece by mail (once — the letter key is unique per hero; skipped if they already own the piece).
 */
export async function sendQuestGift(characterId: string, dayKey: string, questFinished: boolean) {
  const theme = dailyThemeFor(dayKey);
  if (!theme?.questGift || !questFinished) return;
  const piece = LASAUGE_BY_ID[theme.cosmetic];
  if (!piece) return;
  const key = `raid-quest-gift-${dayKey}`;
  if (await db.mail.findUnique({ where: { characterId_key: { characterId, key } }, select: { id: true } })) return;
  if (await db.item.findFirst({ where: { characterId, tier: "lasauge", baseType: piece.id }, select: { id: true } })) return;
  await db.mail.createMany({
    data: [{ characterId, key, from: "Lasauge", subject: `🎁 ${piece.name} for playing today!`, body: theme.questGift, attachment: { kind: "cosmetics", ids: [piece.id], set: theme.set } }],
    skipDuplicates: true,
  });
}
