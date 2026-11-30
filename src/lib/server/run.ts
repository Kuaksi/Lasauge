import "server-only";
import { fromDbClass } from "@/lib/character/classes";
import { powerScore } from "@/lib/gear/items";
import { TIER_BY_ID, TRIVIA, WRONG_ANSWER, rollDropTier, tierForShare, unlockedSlots, type Slot, type Tier } from "@/lib/game/config";
import { formatDayShort, msUntilReset } from "@/lib/time/day";
import { matchAnswer, normalize } from "@/lib/trivia/normalize";
import { createDrop } from "./drops";
import { estimatedShare, pointsFor } from "@/lib/trivia/scoring";
import type { Character, Item, Submission } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { ensureDailySet, yesterdayOf } from "./daily";
import { db } from "./db";
import { applyXp, nextStreak, streakMilestone } from "./progression";
import type { PetDrop } from "./pets";
import { addBlessing, rollBlessing, type Blessing } from "@/lib/game/blessings";
import { triviaStrike } from "./raid";

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

const TIMER_MS = TRIVIA.timerSeconds * 1000;
const ACCEPT_MS = TIMER_MS + TRIVIA.graceSeconds * 1000;

export interface ServedQuestion {
  index: number;
  slot: Slot;
  prompt: string;
  category: string;
  difficulty: string;
  msLeft: number;
  timerMs: number;
}

export interface ItemView {
  id: string;
  slot: Slot;
  tier: Tier;
  name: string;
  baseType: string;
  itemLevel: number;
  upgradeLevel: number;
  stats: Record<string, number>;
  uniqueEffect: string | null;
  setId: string | null;
  uniqueId: string | null;
  /** LASAUGE! cosmetic art id (cosmetic items only) */
  cosmeticId: string | null;
  equipped: boolean;
  power: number;
}

export function itemView(it: Item, cls: ReturnType<typeof fromDbClass>): ItemView {
  return {
    id: it.id,
    slot: it.slot as Slot,
    tier: it.tier as Tier,
    name: it.name,
    baseType: it.baseType,
    itemLevel: it.itemLevel,
    upgradeLevel: it.upgradeLevel,
    stats: it.stats as Record<string, number>,
    uniqueEffect: it.uniqueEffect,
    setId: it.setId,
    uniqueId: it.uniqueId,
    cosmeticId: it.tier === "lasauge" ? it.baseType : null,
    equipped: it.equipped,
    power: powerScore(it, cls),
  };
}

export interface AnswerResult {
  index: number;
  slot: Slot;
  prompt: string;
  rawText: string | null;
  correct: boolean;
  timedOut: boolean;
  matched: string | null;
  tier: Tier | null;
  share: number | null;
  points: number;
  essenceGained: number;
  xpGained: number;
  item: ItemView | null;
  equipped: ItemView | null;
  levelUp: { from: number; to: number } | null;
  runFinished: boolean;
  pet: PetDrop | null;
  /** a blessing for the rest of the day, sometimes granted by correct answers */
  blessing?: Blessing | null;
  /** damage this answer dealt to the weekly raid boss */
  raidStrike?: { dealt: number; killed: boolean } | null;
}

export type QuestState = {
  dayKey: string;
  dayLabel: string;
  msUntilReset: number;
  slotOrder: Slot[];
  total: number;
  status: "not_started" | "in_progress" | "finished";
  current: ServedQuestion | null;
  nextIndex: number;
  answered: { index: number; slot: Slot; tier: Tier | null; points: number; correct: boolean }[];
  totalScore: number;
};

/** How many questions the day's set has (older sets may have fewer than today's count). */
async function questionsIn(dayKey: string): Promise<number> {
  return (await db.dailySet.findUnique({ where: { dayKey }, select: { questionIds: true } }))?.questionIds.length ?? TRIVIA.questionsPerDay;
}

async function loadRun(characterId: string, dayKey: string) {
  return db.run.findUnique({
    where: { characterId_dayKey: { characterId, dayKey } },
    include: { submissions: { orderBy: { index: "asc" } } },
  });
}

function served(sub: Submission, q: { prompt: string; category: string; difficulty: string }, now: Date): ServedQuestion {
  return {
    index: sub.index,
    slot: sub.slot as Slot,
    prompt: q.prompt,
    category: q.category,
    difficulty: q.difficulty,
    msLeft: Math.max(0, sub.servedAt.getTime() + TIMER_MS - now.getTime()),
    timerMs: TIMER_MS,
  };
}

/** Close an open submission whose time ran out (no answer → no drop, +5 Essence). */
async function expireIfNeeded(character: Character, sub: Submission, now: Date): Promise<boolean> {
  if (sub.submittedAt || now.getTime() - sub.servedAt.getTime() <= ACCEPT_MS) return false;
  const total = await questionsIn((await db.run.findUniqueOrThrow({ where: { id: sub.runId }, select: { dayKey: true } })).dayKey);
  await db.$transaction(async (tx) => {
    const claimed = await tx.submission.updateMany({
      where: { id: sub.id, submittedAt: null },
      data: { submittedAt: new Date(sub.servedAt.getTime() + TIMER_MS), points: 0, finalPoints: 0 },
    });
    if (claimed.count === 0) return;
    await tx.character.update({ where: { id: character.id }, data: { essence: { increment: WRONG_ANSWER.essence } } });
    if (sub.index === total - 1) await finishRun(tx, sub.runId, character.id, now);
  });
  return true;
}

export async function getQuestState(character: Character, dayKey: string, now = new Date()): Promise<QuestState> {
  const set = await ensureDailySet(dayKey);
  let run = await loadRun(character.id, dayKey);
  const open = run?.submissions.find((s) => !s.submittedAt);
  if (open && (await expireIfNeeded(character, open, now))) run = await loadRun(character.id, dayKey);

  const answered = (run?.submissions ?? [])
    .filter((s) => s.submittedAt)
    .map((s) => ({ index: s.index, slot: s.slot as Slot, tier: (s.estimatedTier as Tier) ?? null, points: s.points, correct: !!s.answerId }));
  let current: ServedQuestion | null = null;
  const stillOpen = run?.submissions.find((s) => !s.submittedAt);
  if (stillOpen) {
    const q = await db.question.findUniqueOrThrow({ where: { id: stillOpen.questionId }, select: { prompt: true, category: true, difficulty: true } });
    current = served(stillOpen, q, now);
  }
  return {
    dayKey,
    dayLabel: formatDayShort(dayKey),
    msUntilReset: msUntilReset(now),
    slotOrder: set.slotOrder,
    total: set.questionIds.length,
    status: !run ? "not_started" : run.finishedAt ? "finished" : "in_progress",
    current,
    nextIndex: run?.submissions.length ?? 0,
    answered,
    totalScore: run?.totalScore ?? 0,
  };
}

/** Start today's run (idempotent) and serve the first question. */
export async function startRun(character: Character, dayKey: string, now = new Date()) {
  await ensureDailySet(dayKey);
  await db.run.upsert({
    where: { characterId_dayKey: { characterId: character.id, dayKey } },
    create: { characterId: character.id, dayKey, startedAt: now },
    update: {},
  });
  return serveNext(character, dayKey, now);
}

/** Serve the next question (starting its server-side timer). */
export async function serveNext(character: Character, dayKey: string, now = new Date()): Promise<QuestState> {
  const set = await ensureDailySet(dayKey);
  let run = await loadRun(character.id, dayKey);
  if (!run) throw new HttpError(409, "Start today's quest first.");
  if (run.finishedAt) return getQuestState(character, dayKey, now);
  const open = run.submissions.find((s) => !s.submittedAt);
  if (open) {
    if (await expireIfNeeded(character, open, now)) run = await loadRun(character.id, dayKey);
    else return getQuestState(character, dayKey, now); // already serving one: return it unchanged
  }
  if (!run || run.finishedAt) return getQuestState(character, dayKey, now);
  const index = run.submissions.length;
  if (index >= set.questionIds.length) return getQuestState(character, dayKey, now);
  try {
    await db.submission.create({
      data: { runId: run.id, questionId: set.questionIds[index], index, slot: set.slotOrder[index], servedAt: now },
    });
  } catch {
    // concurrent serve of the same index: the unique (runId, index) wins; fall through to state
  }
  return getQuestState(character, dayKey, now);
}

/** A guess that isn't on the list: the question stays open and the player guesses again. */
export interface RetryResult {
  retry: true;
  message: string;
  triesLeft: number;
}

export async function submitAnswer(character: Character, dayKey: string, index: number, rawInput: string, now = new Date(), final = false): Promise<AnswerResult | RetryResult> {
  const run = await loadRun(character.id, dayKey);
  if (!run) throw new HttpError(409, "Start today's quest first.");
  const sub = run.submissions.find((s) => s.index === index);
  if (!sub) throw new HttpError(409, "That question hasn't been served yet.");
  if (sub.submittedAt) throw new HttpError(409, "You already answered that one.");

  const elapsed = now.getTime() - sub.servedAt.getTime();
  const timedOut = elapsed > ACCEPT_MS;
  const rawText = rawInput.trim().slice(0, 120);
  const question = await db.question.findUniqueOrThrow({ where: { id: sub.questionId }, include: { answers: true } });
  const cls = fromDbClass(character.class);

  const normalized = rawText ? normalize(rawText) : "";
  const match = !timedOut && rawText ? matchAnswer(rawText, question.answers.map((a) => ({ id: a.id, canonical: a.canonical, aliases: a.aliases }))) : { kind: "none" as const };
  const answerId = match.kind === "exact" || match.kind === "fuzzy" ? match.answerId : null;
  const answer = answerId ? question.answers.find((a) => a.id === answerId)! : null;

  // Wrong or unclear guess with time left: let them try again (unless they gave up or ran out of tries).
  if (!answer && !timedOut && !final && rawText) {
    const tries = await db.$executeRaw`
      INSERT INTO "AnswerAppeal" ("dayKey", "questionId", "normalizedText", "sampleRaw", "count", "status", "createdAt")
      VALUES (${dayKey}, ${question.id}, ${normalized}, ${rawText}, 1, 'pending', now())
      ON CONFLICT ("dayKey", "questionId", "normalizedText") DO UPDATE SET "count" = "AnswerAppeal"."count" + 1`;
    void tries;
    const used = await db.submission.update({ where: { id: sub.id }, data: { tries: { increment: 1 } }, select: { tries: true } });
    if (used.tries < TRIVIA.maxTries)
      return {
        retry: true,
        message: match.kind === "ambiguous" ? "Close to more than one answer — be more specific!" : "Not on the list — try again!",
        triesLeft: TRIVIA.maxTries - used.tries,
      };
  }
  const total = await questionsIn(dayKey);

  const result = await db.$transaction(async (tx) => {
    const claimed = await tx.submission.updateMany({ where: { id: sub.id, submittedAt: null }, data: { submittedAt: now } });
    if (claimed.count === 0) throw new HttpError(409, "You already answered that one.");
    const fresh = await tx.character.findUniqueOrThrow({ where: { id: character.id } });

    let tier: Tier | null = null;
    let share: number | null = null;
    let item: Item | null = null;
    let equipped: Item | null = null;
    let essenceGained = 0;
    const petDrop: PetDrop | null = null;
    let blessing: Blessing | null = null;
    let raidStrike: { dealt: number; killed: boolean } | null = null;

    if (answer) {
      const [{ count }] = await tx.$queryRaw<{ count: number }[]>`
        INSERT INTO "AnswerDailyCount" ("dayKey", "questionId", "answerId", "count")
        VALUES (${dayKey}, ${question.id}, ${answer.id}, 1)
        ON CONFLICT ("dayKey", "questionId", "answerId") DO UPDATE SET "count" = "AnswerDailyCount"."count" + 1
        RETURNING "count"`;
      const [{ total }] = await tx.$queryRaw<{ total: bigint | number }[]>`
        SELECT COALESCE(SUM("count"), 0) AS total FROM "AnswerDailyCount" WHERE "dayKey" = ${dayKey} AND "questionId" = ${question.id}`;
      share = estimatedShare(Number(count), Number(total), answer.seedPopularity);
      tier = (answer.tier as Tier | null) ?? tierForShare(share);
      // any gear type the hero has unlocked can drop from any question; rarer answer → rarer item
      const slots = unlockedSlots(fresh.level);
      item = await createDrop(tx, { characterId: fresh.id, cls, slot: slots[Math.floor(Math.random() * slots.length)], tier: rollDropTier(tier), itemLevel: fresh.level, source: "trivia" });
      equipped = await tx.item.findFirst({ where: { characterId: fresh.id, slot: sub.slot, equipped: true } });
      // rarer answers have a better chance at a stronger blessing for the rest of the day
      blessing = rollBlessing(tier);
      raidStrike = await triviaStrike(tx, fresh, tier, now);
      if (blessing) await tx.character.update({ where: { id: fresh.id }, data: { blessings: JSON.parse(JSON.stringify(addBlessing(fresh.blessings, dayKey, blessing))) } });
      if (elapsed < TRIVIA.suspiciousFastMs && rawText.length >= TRIVIA.suspiciousMinLength) {
        await tx.suspiciousEvent.create({ data: { characterId: fresh.id, kind: "fast_correct", detail: { dayKey, questionId: question.id, elapsed, rawText } } });
      }
    } else {
      essenceGained = WRONG_ANSWER.essence;
      if (normalized && !timedOut) {
        await tx.$executeRaw`
          INSERT INTO "AnswerAppeal" ("dayKey", "questionId", "normalizedText", "sampleRaw", "count", "status", "createdAt")
          VALUES (${dayKey}, ${question.id}, ${normalized}, ${rawText}, 1, 'pending', now())
          ON CONFLICT ("dayKey", "questionId", "normalizedText") DO UPDATE SET "count" = "AnswerAppeal"."count" + 1`;
      }
    }

    const points = pointsFor(tier);
    await tx.submission.update({
      where: { id: sub.id },
      data: {
        rawText: rawText || null,
        normalizedText: normalized || null,
        answerId: answer?.id ?? null,
        estimatedShare: share,
        estimatedTier: tier,
        finalTier: tier,
        points,
        finalPoints: points,
        itemId: item?.id ?? null,
        ...(item ? { slot: item.slot } : {}),
      },
    });
    await tx.run.update({ where: { id: run.id }, data: { totalScore: { increment: points }, finalScore: { increment: points } } });

    const xp = applyXp(fresh.level, fresh.xp, points);
    await tx.character.update({
      where: { id: fresh.id },
      data: { level: xp.level, xp: xp.xp, essence: { increment: essenceGained } },
    });

    const isLast = index === total - 1;
    if (isLast) await finishRun(tx, run.id, fresh.id, now);

    return {
      index,
      slot: (item?.slot ?? sub.slot) as Slot,
      prompt: question.prompt,
      rawText: rawText || null,
      correct: !!answer,
      timedOut,
      matched: answer?.canonical ?? null,
      tier,
      share,
      points,
      essenceGained,
      xpGained: points,
      item: item ? itemView(item, cls) : null,
      equipped: equipped ? itemView(equipped, cls) : null,
      levelUp: xp.levelsGained > 0 ? { from: fresh.level, to: xp.level } : null,
      runFinished: isLast,
      pet: petDrop,
      blessing,
      raidStrike,
    } satisfies AnswerResult;
  });
  return result;
}

/** Mark the run finished and update streak, stamina bonus and milestone rewards. */
async function finishRun(tx: Tx, runId: string, characterId: string, now: Date) {
  const run = await tx.run.findUniqueOrThrow({ where: { id: runId } });
  if (run.finishedAt) return;
  await tx.run.update({ where: { id: runId }, data: { finishedAt: now } });
  const c = await tx.character.findUniqueOrThrow({ where: { id: characterId } });
  const today = run.dayKey;
  const streak = nextStreak(c.streak, c.lastRunDay, today, yesterdayOf(today));
  const milestone = c.lastRunDay !== today ? streakMilestone(streak) : null;
  const bonus = Math.floor(run.totalScore / 100);
  const sameStaminaDay = c.staminaDay === today;
  await tx.character.update({
    where: { id: characterId },
    data: {
      streak,
      bestStreak: Math.max(c.bestStreak, streak),
      lastRunDay: today,
      staminaDay: today,
      staminaSpentHalves: sameStaminaDay ? c.staminaSpentHalves : 0,
      staminaBonus: bonus,
      essence: { increment: milestone?.essence ?? 0 },
      titles: milestone?.title && !c.titles.includes(milestone.title) ? { push: milestone.title } : undefined,
    },
  });
}

/** Another player's answer to the same question (shown once you've finished your own quest). */
export interface OtherAnswer {
  name: string;
  answer: string | null;
  tier: Tier | null;
  points: number;
}

export interface RunResults {
  dayKey: string;
  dayLabel: string;
  totalScore: number;
  streak: number;
  rank: number | null;
  players: number;
  verified: boolean;
  answers: (AnswerResult & { rarest: { canonical: string; share: number; count: number }[]; others: OtherAnswer[]; allAnswers: { canonical: string; tier: Tier; points: number; picks: number; mine: boolean }[] })[];
  shareText: string;
  milestone: { essence: number; title: string | null } | null;
}

export async function runResults(character: Character, dayKey: string, opts: { emailVerified: boolean; appUrl: string }): Promise<RunResults | null> {
  const run = await loadRun(character.id, dayKey);
  if (!run?.finishedAt) return null;
  const cls = fromDbClass(character.class);
  const qIds = run.submissions.map((s) => s.questionId);
  const [questions, items, counts, fresh] = await Promise.all([
    db.question.findMany({ where: { id: { in: qIds } }, include: { answers: { select: { id: true, canonical: true, tier: true, seedPopularity: true } } } }),
    db.item.findMany({ where: { id: { in: run.submissions.map((s) => s.itemId).filter((x): x is string => !!x) } } }),
    db.answerDailyCount.findMany({ where: { dayKey, questionId: { in: qIds } } }),
    db.character.findUniqueOrThrow({ where: { id: character.id } }),
  ]);
  const score = run.totalScore;
  const [{ ahead }] = await db.$queryRaw<{ ahead: bigint }[]>`
    SELECT COUNT(*) AS ahead FROM "Run" r JOIN "Character" c ON c.id = r."characterId" JOIN "user" u ON u.id = c."userId"
    WHERE r."dayKey" = ${dayKey} AND r."finishedAt" IS NOT NULL AND r."totalScore" > ${score}`;
  const [{ players }] = await db.$queryRaw<{ players: bigint }[]>`
    SELECT COUNT(*) AS players FROM "Run" r JOIN "Character" c ON c.id = r."characterId" JOIN "user" u ON u.id = c."userId"
    WHERE r."dayKey" = ${dayKey} AND r."finishedAt" IS NOT NULL`;

  // Everyone else's answers today (only revealed to players who have finished their own quest).
  const otherSubs = await db.submission.findMany({
    where: { run: { dayKey, characterId: { not: character.id } }, questionId: { in: qIds }, submittedAt: { not: null } },
    select: { questionId: true, rawText: true, answerId: true, estimatedTier: true, points: true, run: { select: { character: { select: { name: true } } } } },
    orderBy: { points: "desc" },
  });

  const answers = run.submissions.map((s) => {
    const q = questions.find((x) => x.id === s.questionId)!;
    const others: OtherAnswer[] = otherSubs
      .filter((o) => o.questionId === s.questionId)
      .map((o) => ({
        name: o.run.character.name,
        answer: o.answerId ? (q.answers.find((a) => a.id === o.answerId)?.canonical ?? o.rawText) : o.rawText,
        tier: (o.estimatedTier as Tier | null) ?? null,
        points: o.points,
      }));
    const qCounts = counts.filter((c) => c.questionId === s.questionId);
    const total = qCounts.reduce((a, c) => a + c.count, 0);
    const rarest = qCounts
      .filter((c) => c.answerId !== s.answerId)
      .sort((a, b) => a.count - b.count)
      .slice(0, 3)
      .map((c) => ({ canonical: q.answers.find((a) => a.id === c.answerId)?.canonical ?? "?", count: c.count, share: total ? c.count / total : 0 }));
    const item = items.find((i) => i.id === s.itemId);
    return {
      index: s.index,
      slot: s.slot as Slot,
      prompt: q.prompt,
      rawText: s.rawText,
      correct: !!s.answerId,
      timedOut: !s.rawText,
      matched: q.answers.find((a) => a.id === s.answerId)?.canonical ?? null,
      tier: (s.estimatedTier as Tier) ?? null,
      share: s.estimatedShare,
      points: s.points,
      essenceGained: s.answerId ? 0 : WRONG_ANSWER.essence,
      xpGained: s.points,
      item: item ? itemView(item, cls) : null,
      equipped: null,
      levelUp: null,
      runFinished: true,
      pet: null,
      rarest,
      others,
      /** every valid answer with its rarity (rarest first) and how many picked it today */
      allAnswers: q.answers
        .map((x) => {
          const t = (x.tier as Tier | null) ?? tierForShare(x.seedPopularity);
          return { canonical: x.canonical, tier: t, points: pointsFor(t), picks: qCounts.find((c) => c.answerId === x.id)?.count ?? 0, mine: x.id === s.answerId };
        })
        .sort((a, b) => b.points - a.points || a.canonical.localeCompare(b.canonical)),
    };
  });

  // one square per question, in order, coloured by answer rarity
  const squares = answers.map((a) => (a.tier ? TIER_BY_ID[a.tier].square : WRONG_ANSWER.square)).join("");
  const questUrl = `${opts.appUrl.replace(/\/$/, "")}/quest`;
  const shareText = `LASAUGE — ${formatDayShort(dayKey)}\n${squares}\nScore ${score} · Streak 🔥${fresh.streak}\nPlay today's quest: ${questUrl}`;

  return {
    dayKey,
    dayLabel: formatDayShort(dayKey),
    totalScore: score,
    streak: fresh.streak,
    rank: Number(ahead) + 1,
    players: Number(players),
    verified: true,
    answers,
    shareText,
    milestone: streakMilestone(fresh.streak),
  };
}
