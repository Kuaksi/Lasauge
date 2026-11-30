import "server-only";
import type { Character } from "@/generated/prisma/client";
import { fromDbClass } from "@/lib/character/classes";
import { BONUS, TRIVIA, TRIVIA_SLOTS, rollBonusDropTier, tierForShare, unlockedSlots, type Slot, type Tier } from "@/lib/game/config";
import { matchAnswer } from "@/lib/trivia/normalize";
import { pointsFor } from "@/lib/trivia/scoring";
import { HttpError } from "./api";
import { db } from "./db";
import { createDrop } from "./drops";
import { applyXp } from "./progression";
import { itemView, type AnswerResult, type RetryResult } from "./run";

const TIMER_MS = TRIVIA.timerSeconds * 1000;
const ACCEPT_MS = TIMER_MS + TRIVIA.graceSeconds * 1000;

export interface BonusState {
  /** bonus questions unlock once today's daily quest is finished */
  unlocked: boolean;
  cost: number;
  essence: number;
  played: number;
  current: { index: number; slot: Slot; prompt: string; difficulty: string; msLeft: number; timerMs: number } | null;
}

const costFor = (played: number) => BONUS.baseCost + BONUS.costStep * played;

async function dailyFinished(characterId: string, dayKey: string) {
  const run = await db.run.findUnique({ where: { characterId_dayKey: { characterId, dayKey } }, select: { finishedAt: true } });
  return !!run?.finishedAt;
}

/** Close a bonus question whose time ran out (no reward). */
async function expireOpen(characterId: string, dayKey: string, now: Date) {
  await db.bonusQuestion.updateMany({
    where: { characterId, dayKey, submittedAt: null, servedAt: { lt: new Date(now.getTime() - ACCEPT_MS) } },
    data: { submittedAt: now },
  });
}

export async function bonusState(character: Character, dayKey: string, now = new Date()): Promise<BonusState> {
  await expireOpen(character.id, dayKey, now);
  const [unlocked, rows, fresh] = await Promise.all([
    dailyFinished(character.id, dayKey),
    db.bonusQuestion.findMany({ where: { characterId: character.id, dayKey }, orderBy: { index: "asc" } }),
    db.character.findUniqueOrThrow({ where: { id: character.id }, select: { essence: true } }),
  ]);
  const open = rows.find((r) => !r.submittedAt);
  let current: BonusState["current"] = null;
  if (open) {
    const q = await db.question.findUniqueOrThrow({ where: { id: open.questionId }, select: { prompt: true, difficulty: true } });
    current = { index: open.index, slot: open.slot as Slot, prompt: q.prompt, difficulty: q.difficulty, msLeft: Math.max(0, open.servedAt.getTime() + TIMER_MS - now.getTime()), timerMs: TIMER_MS };
  }
  return { unlocked, cost: costFor(rows.length), essence: fresh.essence, played: rows.length, current };
}

/** Pay Essence and get a new bonus question (one the player hasn't seen today or as a bonus before). */
export async function startBonus(character: Character, dayKey: string, now = new Date()): Promise<BonusState> {
  if (!(await dailyFinished(character.id, dayKey))) throw new HttpError(409, "Finish today's daily quest first.");
  await expireOpen(character.id, dayKey, now);
  const rows = await db.bonusQuestion.findMany({ where: { characterId: character.id, dayKey }, select: { submittedAt: true } });
  if (rows.some((r) => !r.submittedAt)) return bonusState(character, dayKey, now);
  const cost = costFor(rows.length);
  const [set, seen] = await Promise.all([
    db.dailySet.findUnique({ where: { dayKey }, select: { questionIds: true } }),
    db.bonusQuestion.findMany({ where: { characterId: character.id }, select: { questionId: true } }),
  ]);
  const exclude = [...(set?.questionIds ?? []), ...seen.map((s) => s.questionId)];
  const pool = await db.question.findMany({ where: { active: true, id: { notIn: exclude }, answers: { some: {} } }, select: { id: true } });
  if (!pool.length) throw new HttpError(409, "You've answered every question there is!");
  const questionId = pool[Math.floor(Math.random() * pool.length)].id;
  const slot = TRIVIA_SLOTS[Math.floor(Math.random() * TRIVIA_SLOTS.length)];
  await db.$transaction(async (tx) => {
    const paid = await tx.character.updateMany({ where: { id: character.id, essence: { gte: cost } }, data: { essence: { decrement: cost } } });
    if (paid.count === 0) throw new HttpError(400, `You need ${cost} Essence for a bonus question.`);
    await tx.bonusQuestion.create({ data: { characterId: character.id, dayKey, index: rows.length, questionId, slot, servedAt: now } });
  });
  return bonusState(character, dayKey, now);
}

/** Answer the open bonus question. Wrong guesses can be retried until time runs out, like the daily quest. */
export async function answerBonus(character: Character, dayKey: string, index: number, rawInput: string, now = new Date(), final = false): Promise<AnswerResult | RetryResult> {
  const bq = await db.bonusQuestion.findUnique({ where: { characterId_dayKey_index: { characterId: character.id, dayKey, index } } });
  if (!bq) throw new HttpError(404, "No such bonus question.");
  if (bq.submittedAt) throw new HttpError(409, "You already answered that one.");
  const timedOut = now.getTime() - bq.servedAt.getTime() > ACCEPT_MS;
  const rawText = rawInput.trim().slice(0, 120);
  const question = await db.question.findUniqueOrThrow({ where: { id: bq.questionId }, include: { answers: true } });
  const match = !timedOut && rawText ? matchAnswer(rawText, question.answers.map((a) => ({ id: a.id, canonical: a.canonical, aliases: a.aliases }))) : { kind: "none" as const };
  const answer = match.kind === "exact" || match.kind === "fuzzy" ? question.answers.find((a) => a.id === match.answerId)! : null;

  if (!answer && !timedOut && !final && rawText) {
    const used = await db.bonusQuestion.update({ where: { id: bq.id }, data: { tries: { increment: 1 } }, select: { tries: true } });
    if (used.tries < TRIVIA.maxTries)
      return { retry: true, message: match.kind === "ambiguous" ? "Close to more than one answer — be more specific!" : "Not on the list — try again!", triesLeft: TRIVIA.maxTries - used.tries };
  }

  const cls = fromDbClass(character.class);
  return db.$transaction(async (tx) => {
    const claimed = await tx.bonusQuestion.updateMany({ where: { id: bq.id, submittedAt: null }, data: { submittedAt: now, rawText: rawText || null } });
    if (claimed.count === 0) throw new HttpError(409, "You already answered that one.");
    const fresh = await tx.character.findUniqueOrThrow({ where: { id: character.id } });
    const tier: Tier | null = answer ? ((answer.tier as Tier | null) ?? tierForShare(answer.seedPopularity)) : null;
    const points = pointsFor(tier);
    let item = null;
    let equipped = null;
    if (answer && tier) {
      const slots = unlockedSlots(fresh.level);
      item = await createDrop(tx, { characterId: fresh.id, cls, slot: slots[Math.floor(Math.random() * slots.length)], tier: rollBonusDropTier(tier), itemLevel: fresh.level, source: "bonus" });
      equipped = await tx.item.findFirst({ where: { characterId: fresh.id, slot: item.slot, equipped: true, tier: { not: "lasauge" } } });
    }
    await tx.bonusQuestion.update({ where: { id: bq.id }, data: { answerId: answer?.id ?? null, tier, points, itemId: item?.id ?? null, ...(item ? { slot: item.slot } : {}) } });
    // XP only — bonus questions never add leaderboard points or battle stamina
    const xp = applyXp(fresh.level, fresh.xp, points);
    await tx.character.update({ where: { id: fresh.id }, data: { level: xp.level, xp: xp.xp } });
    return {
      index,
      slot: (item?.slot ?? bq.slot) as Slot,
      prompt: question.prompt,
      rawText: rawText || null,
      correct: !!answer,
      timedOut,
      matched: answer?.canonical ?? null,
      tier,
      share: null,
      points,
      essenceGained: 0,
      xpGained: points,
      item: item ? itemView(item, cls) : null,
      equipped: equipped ? itemView(equipped, cls) : null,
      levelUp: xp.levelsGained > 0 ? { from: fresh.level, to: xp.level } : null,
      runFinished: false,
      pet: null,
    } satisfies AnswerResult;
  });
}

