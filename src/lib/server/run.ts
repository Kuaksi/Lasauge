import "server-only";
import { CATEGORY_BY_SLUG } from "@/lib/questions/categories";
import { TIER_BY_ID, TRIVIA, WRONG_ANSWER, tierForShare, type Slot, type Tier } from "@/lib/game/config";
import { formatDayShort, msUntilReset } from "@/lib/time/day";
import { matchAnswer, normalize } from "@/lib/trivia/normalize";
import { estimatedShare, pointsFor } from "@/lib/trivia/scoring";
import type { Character, Submission } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { ensureDailySet, yesterdayOf } from "./daily";
import { db } from "./db";
import { nextStreak, streakMilestone } from "./progression";
import { ensureRaid, raidBrief, strikeRaid, type RaidBrief, type Strike } from "./raid";
import { grantDailyReward, type DailyReward } from "./cosmetics";

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

const TIMER_MS = TRIVIA.timerSeconds * 1000;
const ACCEPT_MS = TIMER_MS + TRIVIA.graceSeconds * 1000;

export interface ServedQuestion {
  index: number;
  slot: Slot;
  prompt: string;
  category: string;
  /** school subject shown on the card, e.g. "🔬 Science" */
  subject: string;
  difficulty: string;
  /** school grade 1–10 (null for old questions) */
  grade: number | null;
  msLeft: number;
  timerMs: number;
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
  runFinished: boolean;
  /** this answer's hit on the raid boss (correct answers only) */
  strike?: Strike | null;
  /** the cosmetic or pet for finishing today's quest (last answer only) */
  reward?: DailyReward | null;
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
  /** the raid boss your answers hit */
  raid: RaidBrief;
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

function served(sub: Submission, q: { prompt: string; category: string; difficulty: string; grade: number | null }, now: Date): ServedQuestion {
  const cat = CATEGORY_BY_SLUG[q.category];
  return {
    index: sub.index,
    slot: sub.slot as Slot,
    prompt: q.prompt,
    category: q.category,
    subject: cat ? `${cat.icon} ${cat.name}` : q.category,
    difficulty: q.difficulty,
    grade: q.grade,
    msLeft: Math.max(0, sub.servedAt.getTime() + TIMER_MS - now.getTime()),
    timerMs: TIMER_MS,
  };
}

/** Close an open submission whose time ran out (no answer, no strike). */
async function expireIfNeeded(character: Character, sub: Submission, now: Date): Promise<boolean> {
  if (sub.submittedAt || now.getTime() - sub.servedAt.getTime() <= ACCEPT_MS) return false;
  const total = await questionsIn((await db.run.findUniqueOrThrow({ where: { id: sub.runId }, select: { dayKey: true } })).dayKey);
  await db.$transaction(async (tx) => {
    const claimed = await tx.submission.updateMany({
      where: { id: sub.id, submittedAt: null },
      data: { submittedAt: new Date(sub.servedAt.getTime() + TIMER_MS), points: 0, finalPoints: 0 },
    });
    if (claimed.count === 0) return;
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
    const q = await db.question.findUniqueOrThrow({ where: { id: stillOpen.questionId }, select: { prompt: true, category: true, difficulty: true, grade: true } });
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
    raid: await raidBrief(now),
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
  // make sure there's a live boss to hit (the next one arrives lazily after a kill)
  await ensureRaid(now);

  const result = await db.$transaction(async (tx) => {
    const claimed = await tx.submission.updateMany({ where: { id: sub.id, submittedAt: null }, data: { submittedAt: now } });
    if (claimed.count === 0) throw new HttpError(409, "You already answered that one.");
    const fresh = await tx.character.findUniqueOrThrow({ where: { id: character.id } });

    let tier: Tier | null = null;
    let share: number | null = null;
    let strike: Strike | null = null;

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
      // the raid boss takes a hit: rarer answer → harder hit
      strike = await strikeRaid(tx, fresh, tier, now);
      if (elapsed < TRIVIA.suspiciousFastMs && rawText.length >= TRIVIA.suspiciousMinLength) {
        await tx.suspiciousEvent.create({ data: { characterId: fresh.id, kind: "fast_correct", detail: { dayKey, questionId: question.id, elapsed, rawText } } });
      }
    } else {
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
      },
    });
    await tx.run.update({ where: { id: run.id }, data: { totalScore: { increment: points }, finalScore: { increment: points } } });

    const isLast = index === total - 1;
    const reward = isLast ? await finishRun(tx, run.id, fresh.id, now) : null;

    return {
      index,
      slot: sub.slot as Slot,
      prompt: question.prompt,
      rawText: rawText || null,
      correct: !!answer,
      timedOut,
      matched: answer?.canonical ?? null,
      tier,
      share,
      points,
      runFinished: isLast,
      strike,
      reward,
    } satisfies AnswerResult;
  });
  return result;
}

/** Mark the run finished: update the streak (and its milestone title) and hand out the daily reward. */
async function finishRun(tx: Tx, runId: string, characterId: string, now: Date): Promise<DailyReward | null> {
  const run = await tx.run.findUniqueOrThrow({ where: { id: runId } });
  if (run.finishedAt) return null;
  await tx.run.update({ where: { id: runId }, data: { finishedAt: now } });
  const c = await tx.character.findUniqueOrThrow({ where: { id: characterId } });
  const today = run.dayKey;
  const streak = nextStreak(c.streak, c.lastRunDay, today, yesterdayOf(today));
  const milestone = c.lastRunDay !== today ? streakMilestone(streak) : null;
  await tx.character.update({
    where: { id: characterId },
    data: {
      streak,
      bestStreak: Math.max(c.bestStreak, streak),
      lastRunDay: today,
      titles: milestone?.title && !c.titles.includes(milestone.title) ? { push: milestone.title } : undefined,
    },
  });
  const reward = await grantDailyReward(tx, c, today);
  if (reward) await tx.run.update({ where: { id: runId }, data: { reward } });
  return reward;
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
  milestone: { title: string | null } | null;
  reward: DailyReward | null;
}

export async function runResults(character: Character, dayKey: string, opts: { emailVerified: boolean; appUrl: string }): Promise<RunResults | null> {
  const run = await loadRun(character.id, dayKey);
  if (!run?.finishedAt) return null;
  const qIds = run.submissions.map((s) => s.questionId);
  const [questions, counts, fresh] = await Promise.all([
    db.question.findMany({ where: { id: { in: qIds } }, include: { answers: { select: { id: true, canonical: true, tier: true, seedPopularity: true } } } }),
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
      runFinished: true,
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
    reward: (run.reward as DailyReward | null) ?? null,
  };
}
