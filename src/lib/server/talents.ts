import "server-only";
import { fromDbClass } from "@/lib/character/classes";
import { ABILITIES, LOADOUT_SIZE } from "@/lib/combat/abilities";
import { canSpend, learnedAbilities, parseTalents, pointsSpent, pointsTotal, resolveLoadout, respecCost } from "@/lib/combat/talents";
import { Prisma, type Character } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { db } from "./db";

export function talentState(character: Pick<Character, "class" | "level" | "talents" | "loadout" | "essence">) {
  const ranks = parseTalents(character.talents);
  const cls = fromDbClass(character.class);
  return {
    ranks,
    total: pointsTotal(character.level),
    spent: pointsSpent(ranks),
    level: character.level,
    cls,
    learned: learnedAbilities(cls, ranks),
    loadout: resolveLoadout(cls, ranks, character.loadout),
    respecCost: respecCost(ranks),
    essence: character.essence,
  };
}

export async function spendPoint(character: Character, nodeId: string) {
  return db.$transaction(async (tx) => {
    const fresh = await tx.character.findUniqueOrThrow({ where: { id: character.id } });
    const cls = fromDbClass(fresh.class);
    const ranks = parseTalents(fresh.talents);
    const problem = canSpend(cls, fresh.level, ranks, nodeId);
    if (problem) throw new HttpError(400, problem);
    const before = learnedAbilities(cls, ranks);
    ranks[nodeId] = 1;
    // a newly learned ability goes straight into a free battle slot
    let loadout: string[] | undefined;
    const added = learnedAbilities(cls, ranks).filter((id) => !before.includes(id));
    if (added.length && Array.isArray(fresh.loadout)) {
      const cur = resolveLoadout(cls, ranks, fresh.loadout);
      if (cur.length < LOADOUT_SIZE) loadout = [...cur, ...added].slice(0, LOADOUT_SIZE);
    }
    const updated = await tx.character.update({ where: { id: fresh.id }, data: { talents: ranks, ...(loadout ? { loadout } : {}) } });
    return talentState(updated);
  });
}

/** Reset the whole tree for Essence (10 per point spent). */
export async function resetTalents(character: Character) {
  return db.$transaction(async (tx) => {
    const fresh = await tx.character.findUniqueOrThrow({ where: { id: character.id } });
    const cost = respecCost(parseTalents(fresh.talents));
    if (cost === 0) return talentState(fresh);
    const paid = await tx.character.updateMany({ where: { id: fresh.id, essence: { gte: cost } }, data: { essence: { decrement: cost }, talents: {}, loadout: Prisma.DbNull } });
    if (paid.count === 0) throw new HttpError(400, `Resetting costs ${cost} Essence.`);
    return talentState(await tx.character.findUniqueOrThrow({ where: { id: fresh.id } }));
  });
}

/** Choose the (up to 4) abilities taken into battle. */
export async function setLoadout(character: Character, ids: string[]) {
  const cls = fromDbClass(character.class);
  const learned = learnedAbilities(cls, character.talents);
  const unique = [...new Set(ids)];
  if (unique.length > LOADOUT_SIZE) throw new HttpError(400, `You can equip ${LOADOUT_SIZE} abilities.`);
  for (const id of unique) if (!ABILITIES[id] || !learned.includes(id)) throw new HttpError(400, "You haven't learned that ability.");
  const updated = await db.character.update({ where: { id: character.id }, data: { loadout: unique } });
  return talentState(updated);
}
