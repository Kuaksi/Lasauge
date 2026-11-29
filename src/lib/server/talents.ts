import "server-only";
import { fromDbClass } from "@/lib/character/classes";
import { canSpend, parseTalents, pointsSpent, pointsTotal } from "@/lib/combat/talents";
import type { Character } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { db } from "./db";

export function talentState(character: Character) {
  const ranks = parseTalents(character.talents);
  return { ranks, total: pointsTotal(character.level), spent: pointsSpent(ranks), level: character.level, cls: fromDbClass(character.class) };
}

export async function spendPoint(character: Character, nodeId: string) {
  return db.$transaction(async (tx) => {
    const fresh = await tx.character.findUniqueOrThrow({ where: { id: character.id } });
    const ranks = parseTalents(fresh.talents);
    const problem = canSpend(fromDbClass(fresh.class), fresh.level, ranks, nodeId);
    if (problem) throw new HttpError(400, problem);
    ranks[nodeId] = (ranks[nodeId] ?? 0) + 1;
    const updated = await tx.character.update({ where: { id: fresh.id }, data: { talents: ranks } });
    return talentState(updated);
  });
}

export async function resetTalents(character: Character) {
  const updated = await db.character.update({ where: { id: character.id }, data: { talents: {} } });
  return talentState(updated);
}
