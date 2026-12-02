import "server-only";
import { rivalries } from "./arena";
import { TOTAL_STAGES } from "@/lib/combat/stages";
import { createDrop } from "./drops";
import { parseAppearance } from "@/lib/character/appearance";
import { CLASS_IDS, fromDbClass, toDbClass, type ClassId } from "@/lib/character/classes";
import { buildProfile, partyPets } from "@/lib/combat/profile";
import { TRIVIA, rollDropTier, tierForShare, unlockedSlots, type Tier } from "@/lib/game/config";
import { addDays, dayKeyFor } from "@/lib/time/day";
import { matchKey } from "@/lib/trivia/normalize";
import { estimatedShare, finalTier, pointsFor, updatePriors } from "@/lib/trivia/scoring";
import { HttpError } from "./api";
import { equippedTiers } from "./character";
import { ensureDailySet } from "./daily";
import { db } from "./db";
import { awardDailyChampions } from "./champions";
import { applyXp } from "./progression";
import { itemView } from "./run";

export type BoardKind = "today" | "week" | "alltime" | "stage" | `class:${ClassId}` | `raid:${number}`;

interface BoardRow { characterId: string; name: string; cls: ClassId; level: number; score: number; appearance: unknown; gear: Record<string, string> }

async function decorate(rows: { characterId: string; score: number }[]): Promise<BoardRow[]> {
  if (!rows.length) return [];
  const chars = await db.character.findMany({ where: { id: { in: rows.map((r) => r.characterId) } }, include: { items: { where: { equipped: true }, select: { slot: true, tier: true, equipped: true, uniqueId: true, baseType: true } } } });
  const byId = new Map(chars.map((c) => [c.id, c]));
  return rows
    .filter((r) => byId.has(r.characterId))
    .map((r) => {
      const c = byId.get(r.characterId)!;
      return { characterId: c.id, name: c.name, cls: fromDbClass(c.class), level: c.level, score: r.score, appearance: parseAppearance(c.appearance), gear: equippedTiers(c.items) };
    });
}

/** Leaderboards. Only verified-email players' runs count. */
export async function leaderboard(kind: BoardKind, meId: string | null, limit = 50) {
  const today = dayKeyFor();
  let rows: { characterId: string; score: number }[] = [];
  if (kind === "today") {
    rows = await db.$queryRaw`
      SELECT r."characterId", r."totalScore"::int AS score FROM "Run" r
      JOIN "Character" c ON c.id = r."characterId" JOIN "user" u ON u.id = c."userId"
      WHERE r."dayKey" = ${today} AND r."finishedAt" IS NOT NULL
      ORDER BY r."totalScore" DESC, r."finishedAt" ASC LIMIT 500`;
  } else if (kind === "week" || kind === "alltime" || kind.startsWith("class:")) {
    const since = kind === "week" ? addDays(today, -6) : "0000-00-00";
    const cls = kind.startsWith("class:") ? toDbClass(kind.slice(6) as ClassId) : null;
    rows = cls
      ? await db.$queryRaw`
        SELECT r."characterId", SUM(r."finalScore")::int AS score FROM "Run" r
        JOIN "Character" c ON c.id = r."characterId" JOIN "user" u ON u.id = c."userId"
        WHERE r."dayKey" >= ${since} AND r."finishedAt" IS NOT NULL AND c."class"::text = ${cls}
        GROUP BY r."characterId" ORDER BY score DESC LIMIT 500`
      : await db.$queryRaw`
        SELECT r."characterId", SUM(r."finalScore")::int AS score FROM "Run" r
        JOIN "Character" c ON c.id = r."characterId" JOIN "user" u ON u.id = c."userId"
        WHERE r."dayKey" >= ${since} AND r."finishedAt" IS NOT NULL
        GROUP BY r."characterId" ORDER BY score DESC LIMIT 500`;
  } else if (kind.startsWith("raid:")) {
    // Fastest win (fewest turns) against one boss.
    const stageId = Number(kind.slice(5));
    rows = await db.$queryRaw`
      SELECT p."characterId", p."bestTicks"::int AS score FROM "StageProgress" p
      WHERE p."stageId" = ${stageId} ORDER BY p."bestTicks" ASC, p."clearedAt" ASC LIMIT 500`;
  } else if (kind === "stage") {
    rows = await db.$queryRaw`
      SELECT c.id AS "characterId", c."highestStage"::int AS score FROM "Character" c JOIN "user" u ON u.id = c."userId"
      WHERE c."highestStage" > 0 ORDER BY c."highestStage" DESC, c.level DESC, c."updatedAt" ASC LIMIT 500`;
  }
  const myIndex = meId ? rows.findIndex((r) => r.characterId === meId) : -1;
  const top = await decorate(rows.slice(0, limit));
  const me = myIndex >= limit ? (await decorate([rows[myIndex]]))[0] : null;
  return { kind, rows: top.map((r, i) => ({ ...r, rank: i + 1 })), me: me ? { ...me, rank: myIndex + 1 } : null, myRank: myIndex >= 0 ? myIndex + 1 : null, total: rows.length };
}

export const BOARD_KINDS: BoardKind[] = [
  "today",
  "week",
  "alltime",
  "stage",
  ...CLASS_IDS.map((c) => `class:${c}` as BoardKind),
  ...Array.from({ length: TOTAL_STAGES }, (_, i) => `raid:${i + 1}` as BoardKind),
];

export async function publicProfile(name: string) {
  const c = await db.character.findUnique({ where: { nameKey: name.trim().toLowerCase() }, include: { items: { where: { equipped: true } } } });
  if (!c) return null;
  const cls = fromDbClass(c.class);
  const profile = buildProfile(c.name, cls, c.level, c.items, c.talents, { race: parseAppearance(c.appearance).race, party: c.party, loadout: c.loadout });
  const [best, rarest, runs] = await Promise.all([
    db.run.findFirst({ where: { characterId: c.id, finishedAt: { not: null } }, orderBy: { finalScore: "desc" }, select: { finalScore: true, dayKey: true } }),
    db.$queryRaw<{ canonical: string; share: number; dayKey: string; prompt: string }[]>`
      SELECT a.canonical, s."estimatedShare" AS share, r."dayKey", q.prompt FROM "Submission" s
      JOIN "Run" r ON r.id = s."runId" JOIN "Answer" a ON a.id = s."answerId" JOIN "Question" q ON q.id = s."questionId"
      WHERE r."characterId" = ${c.id} AND s."answerId" IS NOT NULL AND s."estimatedShare" IS NOT NULL
      ORDER BY s."estimatedShare" ASC LIMIT 1`,
    db.run.count({ where: { characterId: c.id, finishedAt: { not: null } } }),
  ]);
  const [h2h, ratings] = await Promise.all([rivalries(c.id), db.arenaRating.findMany({ where: { characterId: c.id } })]);
  return {
    h2h,
    arena: { hero: ratings.find((r) => r.mode === "hero") ?? null, trivia: ratings.find((r) => r.mode === "trivia") ?? null },
    name: c.name,
    cls,
    level: c.level,
    appearance: parseAppearance(c.appearance),
    gear: equippedTiers(c.items),
    items: c.items.map((i) => itemView(i, cls)),
    stats: profile.stats,
    streak: c.streak,
    bestStreak: c.bestStreak,
    highestStage: c.highestStage,
    titles: c.titles,
    activeTitle: c.activeTitle,
    bestScore: best ? { score: best.finalScore, dayKey: best.dayKey } : null,
    rarest: rarest[0] ?? null,
    runs,
  };
}

/** Yesterday's (or any past day's) full answer distribution. Only available once the day is over. */
export async function dailyRecap(dayKey: string) {
  if (dayKey >= dayKeyFor()) throw new HttpError(403, "The recap unlocks after the daily reset.");
  const set = await db.dailySet.findUnique({ where: { dayKey } });
  if (!set) return null;
  const questions = await db.question.findMany({ where: { id: { in: set.questionIds } }, include: { answers: { select: { id: true, canonical: true } } } });
  const counts = await db.answerDailyCount.findMany({ where: { dayKey, questionId: { in: set.questionIds } } });
  const players = await db.run.count({ where: { dayKey, finishedAt: { not: null } } });
  return {
    dayKey,
    players,
    finalized: !!set.finalizedAt,
    questions: set.questionIds.map((qid, i) => {
      const q = questions.find((x) => x.id === qid)!;
      const qc = counts.filter((c) => c.questionId === qid);
      const total = qc.reduce((a, c) => a + c.count, 0);
      const name = (id: string) => q.answers.find((a) => a.id === id)?.canonical ?? "?";
      const sorted = [...qc].sort((a, b) => b.count - a.count);
      return {
        slot: set.slotOrder[i],
        prompt: q.prompt,
        correct: total,
        distinct: qc.length,
        top: sorted.slice(0, 8).map((c) => ({ canonical: name(c.answerId), count: c.count, share: total ? c.count / total : 0 })),
        unique: sorted.filter((c) => c.count === 1).slice(0, 20).map((c) => name(c.answerId)),
      };
    }),
  };
}

/**
 * Close a day: recompute final rarity with live data only (unique answers = Mythic), update leaderboard
 * scores (finalScore), and nudge each answer's seedPopularity towards what players actually said.
 * Gear that already dropped is never taken away. Idempotent.
 */
export async function finalizeDay(dayKey: string) {
  const set = await db.dailySet.findUnique({ where: { dayKey } });
  if (!set || set.finalizedAt) return { dayKey, skipped: true };
  const counts = await db.answerDailyCount.findMany({ where: { dayKey } });
  const totals = new Map<string, number>();
  for (const c of counts) totals.set(c.questionId, (totals.get(c.questionId) ?? 0) + c.count);
  const countOf = new Map(counts.map((c) => [`${c.questionId}:${c.answerId}`, c.count]));
  const subs = await db.submission.findMany({ where: { run: { dayKey }, answerId: { not: null } }, select: { id: true, questionId: true, answerId: true } });
  const fixedTiers = new Map(
    (await db.answer.findMany({ where: { id: { in: [...new Set(subs.map((s) => s.answerId!))] }, tier: { not: null } }, select: { id: true, tier: true } })).map((a) => [a.id, a.tier as Tier]),
  );
  await db.$transaction(
    subs.map((s) => {
      const fixed = fixedTiers.get(s.answerId!);
      const f = fixed ? { tier: fixed } : finalTier(countOf.get(`${s.questionId}:${s.answerId}`) ?? 1, totals.get(s.questionId) ?? 1);
      return db.submission.update({ where: { id: s.id }, data: { finalTier: f.tier, finalPoints: pointsFor(f.tier) } });
    }),
  );
  await db.$executeRaw`
    UPDATE "Run" r SET "finalScore" = COALESCE((SELECT SUM(s."finalPoints") FROM "Submission" s WHERE s."runId" = r.id), 0)
    WHERE r."dayKey" = ${dayKey}`;
  for (const qid of set.questionIds) {
    const total = totals.get(qid) ?? 0;
    if (total < TRIVIA.priorMinSamples) continue;
    const answers = await db.answer.findMany({ where: { questionId: qid }, select: { id: true, seedPopularity: true } });
    const qCounts = new Map(counts.filter((c) => c.questionId === qid).map((c) => [c.answerId, c.count]));
    const next = updatePriors(answers, qCounts);
    await db.$transaction([...next.entries()].map(([id, v]) => db.answer.update({ where: { id }, data: { seedPopularity: v } })));
  }
  await db.dailySet.update({ where: { dayKey }, data: { finalizedAt: new Date() } });
  return { dayKey, submissions: subs.length };
}

/** Nightly job: finalize yesterday, prepare today. Safe to run any number of times. */
export async function rollover(now = new Date()) {
  const today = dayKeyFor(now);
  const finalized = await finalizeDay(addDays(today, -1));
  const set = await ensureDailySet(today);
  // yesterday's #1 (and any day that was missed) gets a silly prize by mail
  const champions = await awardDailyChampions(now);
  return { today, finalized, todaySet: set.questionIds, champions };
}

// ───────────────────────────── Admin: appeals ─────────────────────────────

export async function pendingAppeals(limit = 50) {
  const rows = await db.answerAppeal.findMany({ where: { status: "pending" }, orderBy: [{ count: "desc" }, { createdAt: "desc" }], take: limit });
  const qs = await db.question.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.questionId))] } }, select: { id: true, prompt: true } });
  return rows.map((r) => ({ ...r, prompt: qs.find((q) => q.id === r.questionId)?.prompt ?? "" }));
}

/**
 * Approve a wrong answer players gave: add it as a valid answer (or as an alias of an existing one), then
 * re-score retroactively every submission that typed it — they get their points, XP and a gear drop.
 */
export async function approveAppeal(dayKey: string, questionId: string, normalizedText: string, opts: { canonical: string; aliasOf?: string | null }) {
  const appeal = await db.answerAppeal.findUnique({ where: { dayKey_questionId_normalizedText: { dayKey, questionId, normalizedText } } });
  if (!appeal || appeal.status !== "pending") throw new HttpError(404, "Appeal not found.");
  let answerId: string;
  if (opts.aliasOf) {
    const target = await db.answer.findFirst({ where: { id: opts.aliasOf, questionId } });
    if (!target) throw new HttpError(404, "Answer to alias not found.");
    await db.answer.update({ where: { id: target.id }, data: { aliases: [...new Set([...target.aliases, opts.canonical])] } });
    answerId = target.id;
  } else {
    const created = await db.answer.create({ data: { questionId, canonical: opts.canonical.trim(), aliases: [], seedPopularity: 0.01, approvedAt: new Date(), source: "appeal" } });
    answerId = created.id;
  }
  const key = matchKey(normalizedText);
  const subs = await db.submission.findMany({
    where: { questionId, answerId: null, normalizedText: { not: null } },
    include: { run: { include: { character: true } } },
  });
  const affected = subs.filter((s) => matchKey(s.normalizedText!) === key);
  let rescored = 0;
  for (const s of affected) {
    await db.$transaction(async (tx) => {
      const day = s.run.dayKey;
      const [{ count }] = await tx.$queryRaw<{ count: number }[]>`
        INSERT INTO "AnswerDailyCount" ("dayKey", "questionId", "answerId", "count") VALUES (${day}, ${questionId}, ${answerId}, 1)
        ON CONFLICT ("dayKey", "questionId", "answerId") DO UPDATE SET "count" = "AnswerDailyCount"."count" + 1 RETURNING "count"`;
      const [{ total }] = await tx.$queryRaw<{ total: bigint }[]>`SELECT COALESCE(SUM("count"),0) AS total FROM "AnswerDailyCount" WHERE "dayKey" = ${day} AND "questionId" = ${questionId}`;
      const share = estimatedShare(Number(count), Number(total), 0.01);
      const tier = tierForShare(share);
      const points = pointsFor(tier);
      const c = s.run.character;
      const cls = fromDbClass(c.class);
      const slots = unlockedSlots(c.level);
      const item = await createDrop(tx, { characterId: c.id, cls, slot: slots[Math.floor(Math.random() * slots.length)], tier: rollDropTier(tier as Tier), itemLevel: c.level, source: "appeal" });
      await tx.submission.update({ where: { id: s.id }, data: { answerId, estimatedShare: share, estimatedTier: tier, finalTier: tier, points, finalPoints: points, itemId: item.id } });
      await tx.run.update({ where: { id: s.runId }, data: { totalScore: { increment: points }, finalScore: { increment: points } } });
      const xp = applyXp(c.level, c.xp, points);
      await tx.character.update({ where: { id: c.id }, data: { level: xp.level, xp: xp.xp } });
    });
    rescored++;
  }
  await db.answerAppeal.updateMany({ where: { questionId, normalizedText }, data: { status: "approved", resolvedAt: new Date() } });
  return { answerId, rescored };
}

export async function rejectAppeal(dayKey: string, questionId: string, normalizedText: string) {
  await db.answerAppeal.updateMany({ where: { dayKey, questionId, normalizedText }, data: { status: "rejected", resolvedAt: new Date() } });
}

export async function adminQuestionSearch(q: string) {
  return db.question.findMany({
    where: q ? { OR: [{ prompt: { contains: q, mode: "insensitive" } }, { id: { contains: q } }] } : {},
    take: 25,
    orderBy: { id: "asc" },
    include: { answers: { orderBy: { seedPopularity: "desc" } } },
  });
}

export async function adminToday() {
  const today = dayKeyFor();
  const set = await ensureDailySet(today);
  const qs = await db.question.findMany({ where: { id: { in: set.questionIds } }, include: { answers: true } });
  const counts = await db.answerDailyCount.findMany({ where: { dayKey: today } });
  return set.questionIds.map((qid) => {
    const q = qs.find((x) => x.id === qid)!;
    const qc = counts.filter((c) => c.questionId === qid).sort((a, b) => b.count - a.count);
    return { id: q.id, prompt: q.prompt, distribution: qc.map((c) => ({ canonical: q.answers.find((a) => a.id === c.answerId)?.canonical ?? "?", count: c.count })) };
  });
}

export async function adminUpdateAnswer(answerId: string, data: { canonical?: string; aliases?: string[] }) {
  return db.answer.update({ where: { id: answerId }, data });
}

export async function adminAddAnswer(questionId: string, canonical: string, aliases: string[]) {
  return db.answer.create({ data: { questionId, canonical, aliases, seedPopularity: 0.01, approvedAt: new Date(), source: "admin" } });
}

/** The town's townsfolk: the all-time top 10 (by score; falls back to furthest stage), with their looks, gear and first pet. */
export async function townFolk(meId: string | null) {
  let board = await leaderboard("alltime", null, 10);
  if (board.rows.length < 10) {
    const stage = await leaderboard("stage", null, 10);
    const seen = new Set(board.rows.map((r) => r.characterId));
    board = { ...board, rows: [...board.rows, ...stage.rows.filter((r) => !seen.has(r.characterId))].slice(0, 10).map((r, i) => ({ ...r, rank: i + 1 })) };
  }
  const chars = await db.character.findMany({ where: { id: { in: board.rows.map((r) => r.characterId) } }, select: { id: true, class: true, party: true, activeTitle: true } });
  const byId = new Map(chars.map((c) => [c.id, c]));
  return board.rows
    .filter((r) => r.characterId !== meId)
    .map((r) => {
      const c = byId.get(r.characterId);
      const pet = c ? partyPets(fromDbClass(c.class), c.party)[0] : null;
      return { id: r.characterId, rank: r.rank, name: r.name, cls: r.cls, level: r.level, appearance: r.appearance, gear: r.gear, title: c?.activeTitle ?? null, pet: pet ? { sprite: pet.sprite, grade: pet.grade, name: pet.name } : null };
    });
}
