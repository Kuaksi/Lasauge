import "server-only";
import { randomInt } from "node:crypto";
import { parseAppearance } from "@/lib/character/appearance";
import { fromDbClass, type ClassId } from "@/lib/character/classes";
import { ARENA, elo, rankFor } from "@/lib/arena/config";
import { LIVE } from "@/lib/live/config";
import { triviaWinner, type DuelAnswer } from "@/lib/arena/trivia";
import { TRIVIA, type Tier } from "@/lib/game/config";
import { matchAnswer } from "@/lib/trivia/normalize";
import { addDays, dayKeyFor, startOfDay } from "@/lib/time/day";
import type { Character, Duel, Prisma } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { equippedTiers } from "./character";
import { db } from "./db";

type Tx = Prisma.TransactionClient;
/** Only trivia duels exist now; "hero" survives only on old rows (closed as expired). */
export type DuelMode = "trivia";
type Side = "challenger" | "opponent";

interface TriviaData { questionIds: string[]; answers: Record<Side, DuelAnswer[]>; served: Record<Side, { index: number; at: string; tries: number } | null> }

const TIMER_MS = ARENA.triviaSeconds * 1000;
const ACCEPT_MS = TIMER_MS + TRIVIA.graceSeconds * 1000;
const json = (v: unknown) => JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;

function sideOf(d: Duel, characterId: string): Side {
  if (d.challengerId === characterId) return "challenger";
  if (d.opponentId === characterId) return "opponent";
  throw new HttpError(403, "That's not your duel.");
}

async function ratingOf(tx: Tx | typeof db, characterId: string, mode: DuelMode) {
  return (await tx.arenaRating.findUnique({ where: { characterId_mode: { characterId, mode } } })) ?? { characterId, mode, rating: ARENA.startRating, wins: 0, losses: 0 };
}

/** Refund old wagers (duels made before wagers were removed). */
async function refundWager(tx: Tx, d: Duel) {
  if (!d.wager) return;
  await tx.character.update({ where: { id: d.challengerId }, data: { essence: { increment: d.wager } } });
  if (d.accepted) await tx.character.update({ where: { id: d.opponentId }, data: { essence: { increment: d.wager } } });
}

/** Expire stale challenges and close any leftover hero-mode duels (lazy; idempotent). */
async function expireDuels(now = new Date()) {
  const stale = await db.duel.findMany({ where: { status: "open", OR: [{ expiresAt: { lte: now } }, { mode: "hero" }] } });
  for (const d of stale) {
    await db.$transaction(async (tx) => {
      const done = await tx.duel.updateMany({ where: { id: d.id, status: "open" }, data: { status: "expired", finishedAt: now } });
      if (done.count) await refundWager(tx, d);
    });
  }
}

/** Questions neither player has seen in the last 30 days (not today's daily set). */
async function pickTriviaQuestions(a: string, b: string): Promise<string[]> {
  const since = startOfDay(addDays(dayKeyFor(), -ARENA.triviaFreshDays));
  const sinceKey = addDays(dayKeyFor(), -ARENA.triviaFreshDays);
  const [subs, bonus, sets, duels] = await Promise.all([
    db.submission.findMany({ where: { run: { characterId: { in: [a, b] }, dayKey: { gte: sinceKey } } }, select: { questionId: true } }),
    db.bonusQuestion.findMany({ where: { characterId: { in: [a, b] }, servedAt: { gte: since } }, select: { questionId: true } }),
    db.dailySet.findMany({ where: { dayKey: { gte: dayKeyFor() } }, select: { questionIds: true } }),
    db.duel.findMany({ where: { mode: "trivia", createdAt: { gte: since }, OR: [{ challengerId: { in: [a, b] } }, { opponentId: { in: [a, b] } }] }, select: { data: true } }),
  ]);
  const seen = new Set<string>([...subs.map((s) => s.questionId), ...bonus.map((s) => s.questionId), ...sets.flatMap((s) => s.questionIds), ...duels.flatMap((d) => (d.data as unknown as TriviaData).questionIds ?? [])]);
  const pool = (await db.question.findMany({ where: { active: true, answers: { some: {} } }, select: { id: true } })).map((q) => q.id).filter((id) => !seen.has(id));
  if (pool.length < ARENA.triviaQuestions) throw new HttpError(409, "Not enough fresh questions for a trivia duel right now.");
  const out: string[] = [];
  while (out.length < ARENA.triviaQuestions) {
    const id = pool.splice(randomInt(0, pool.length), 1)[0];
    out.push(id);
  }
  return out;
}

// ───────────── lobby ─────────────

export async function arenaLobby(me: Character) {
  await expireDuels();
  const [players, ratings, duels] = await Promise.all([
    db.character.findMany({ select: { id: true, name: true, class: true, appearance: true, lastSeenAt: true, items: { where: { equipped: true }, select: { slot: true, tier: true, equipped: true, uniqueId: true, baseType: true } } }, orderBy: { name: "asc" } }),
    db.arenaRating.findMany({ where: { mode: "trivia" } }),
    db.duel.findMany({ where: { OR: [{ challengerId: me.id }, { opponentId: me.id }] }, orderBy: { createdAt: "desc" }, take: 200 }),
  ]);
  const rating = (id: string) => ratings.find((r) => r.characterId === id) ?? { rating: ARENA.startRating, wins: 0, losses: 0 };
  const champ = ratings.filter((r) => r.wins + r.losses > 0).sort((a, b) => b.rating - a.rating)[0]?.characterId ?? null;
  const rankOf = (id: string) => (champ === id ? "Lasauge Champion" : rankFor(rating(id).rating).name);
  // head-to-head and rival
  const h2h = new Map<string, { w: number; l: number }>();
  for (const d of duels.filter((x) => x.status === "done")) {
    const foe = d.challengerId === me.id ? d.opponentId : d.challengerId;
    const rec = h2h.get(foe) ?? { w: 0, l: 0 };
    if (d.winnerId === me.id) rec.w++;
    else if (d.winnerId) rec.l++;
    h2h.set(foe, rec);
  }
  const rival = [...h2h.entries()].sort((a, b) => b[1].w + b[1].l - (a[1].w + a[1].l))[0]?.[0] ?? null;
  const names = new Map(players.map((p) => [p.id, p.name]));
  const view = (d: Duel) => {
    const side = sideOf(d, me.id);
    return {
      id: d.id,
      mode: d.mode,
      status: d.status,
      accepted: d.accepted,
      side,
      foe: names.get(side === "challenger" ? d.opponentId : d.challengerId) ?? "?",
      myTurn: d.status === "open" && myPartLeft(d, side),
      live: !!(d.data as { live?: unknown }).live,
      winner: d.winnerId ? (d.winnerId === me.id ? "me" : "foe") : null,
      ratingDelta: d.ratingDelta,
      expiresAt: d.expiresAt.toISOString(),
      createdAt: d.createdAt.toISOString(),
    };
  };
  return {
    me: { id: me.id, trivia: { ...rating(me.id), rank: rankOf(me.id) } },
    players: players
      .filter((p) => p.id !== me.id)
      .map((p) => ({
        id: p.id,
        name: p.name,
        cls: fromDbClass(p.class) as ClassId,
        appearance: parseAppearance(p.appearance),
        gear: equippedTiers(p.items),
        trivia: { ...rating(p.id), rank: rankOf(p.id) },
        h2h: h2h.get(p.id) ?? { w: 0, l: 0 },
        rival: rival === p.id,
        online: !!p.lastSeenAt && Date.now() - p.lastSeenAt.getTime() < LIVE.onlineMs,
      })),
    // only trivia duels are shown (old hero duels are history nobody can open any more)
    duels: duels.filter((d) => d.mode === "trivia").slice(0, 30).map(view),
  };
}

function myPartLeft(d: Duel, side: Side) {
  if (d.mode !== "trivia") return false;
  const t = d.data as unknown as TriviaData;
  return (t.answers?.[side]?.length ?? 0) < (t.questionIds?.length ?? ARENA.triviaQuestions);
}

/** Duels waiting for me (for the nav badge). */
export async function pendingDuels(characterId: string) {
  const open = await db.duel.findMany({ where: { status: "open", mode: "trivia", expiresAt: { gt: new Date() }, OR: [{ challengerId: characterId }, { opponentId: characterId }] } });
  return open.filter((d) => myPartLeft(d, sideOf(d, characterId))).length;
}

// ───────────── challenge flow ─────────────

/** Challenge someone to a trivia duel. Hero duels and wagers are gone: `mode: "hero"` is rejected, and nothing is staked. */
export async function challenge(me: Character, input: { opponentId: string; mode?: string }) {
  if (input.mode && input.mode !== "trivia") throw new HttpError(400, "Hero duels are gone — challenge them to a trivia duel!");
  if (input.opponentId === me.id) throw new HttpError(400, "You can't duel yourself.");
  const foe = await db.character.findUnique({ where: { id: input.opponentId } });
  if (!foe) throw new HttpError(404, "No such player.");
  const existing = await db.duel.findFirst({ where: { status: "open", mode: "trivia", OR: [{ challengerId: me.id, opponentId: foe.id }, { challengerId: foe.id, opponentId: me.id }] } });
  if (existing) throw new HttpError(409, "You already have an open duel with them.");
  const data: TriviaData = { questionIds: await pickTriviaQuestions(me.id, foe.id), answers: { challenger: [], opponent: [] }, served: { challenger: null, opponent: null } };
  const d = await db.duel.create({ data: { mode: "trivia", challengerId: me.id, opponentId: foe.id, fair: false, wager: 0, data: json(data), expiresAt: new Date(Date.now() + ARENA.expireMs) } });
  return { id: d.id };
}

export async function respond(me: Character, duelId: string, accept: boolean) {
  await expireDuels();
  return db.$transaction(async (tx) => {
    const d = await tx.duel.findUnique({ where: { id: duelId } });
    if (!d || d.opponentId !== me.id) throw new HttpError(404, "No such challenge.");
    if (d.status !== "open" || d.accepted) throw new HttpError(409, "That challenge isn't waiting for an answer.");
    if (!accept) {
      await tx.duel.update({ where: { id: d.id }, data: { status: "declined", finishedAt: new Date() } });
      await refundWager(tx, d);
      return { ok: true };
    }
    await tx.duel.update({ where: { id: d.id }, data: { accepted: true } });
    return { ok: true };
  });
}

async function loadDuel(me: Character, duelId: string) {
  const d = await db.duel.findUnique({ where: { id: duelId } });
  if (!d) throw new HttpError(404, "No such duel.");
  const side = sideOf(d, me.id);
  if (d.status === "open" && d.expiresAt <= new Date()) {
    await expireDuels();
    throw new HttpError(410, "That challenge expired.");
  }
  return { d, side };
}

export async function duelState(me: Character, duelId: string) {
  const { d, side } = await loadDuel(me, duelId);
  if (d.mode !== "trivia") throw new HttpError(410, "Hero duels are gone.");
  const foeId = side === "challenger" ? d.opponentId : d.challengerId;
  const foe = await db.character.findUniqueOrThrow({ where: { id: foeId }, include: { items: { where: { equipped: true } } } });
  const t = d.data as unknown as TriviaData;
  const other: Side = side === "challenger" ? "opponent" : "challenger";
  const doneMine = (t.answers[side]?.length ?? 0) >= t.questionIds.length;
  const showAll = d.status !== "open" || (doneMine && (t.answers[other]?.length ?? 0) >= t.questionIds.length);
  const prompts = showAll || doneMine ? await db.question.findMany({ where: { id: { in: t.questionIds } }, select: { id: true, prompt: true } }) : [];
  return {
    id: d.id,
    side,
    status: d.status,
    accepted: d.accepted,
    expiresAt: d.expiresAt.toISOString(),
    winner: d.winnerId ? (d.winnerId === me.id ? "me" : "foe") : null,
    ratingDelta: d.ratingDelta,
    foe: { id: foe.id, name: foe.name, cls: fromDbClass(foe.class), appearance: parseAppearance(foe.appearance), gear: equippedTiers(foe.items) },
    rounds: t.questionIds.length,
    myAnswers: t.answers[side] ?? [],
    theirAnswers: showAll ? t.answers[other] ?? [] : (t.answers[other] ?? []).map((a) => ({ index: a.index })),
    prompts: t.questionIds.map((id) => prompts.find((p) => p.id === id)?.prompt ?? null),
  };
}

// ───────────── Trivia Duel ─────────────

export async function nextDuelQuestion(me: Character, duelId: string, now = new Date()) {
  const { d, side } = await loadDuel(me, duelId);
  if (d.mode !== "trivia" || d.status !== "open") throw new HttpError(409, "That duel isn't open.");
  if (side === "opponent" && !d.accepted) throw new HttpError(409, "Accept the challenge first.");
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`duel:${d.id}`}))`;
    const fresh = await tx.duel.findUniqueOrThrow({ where: { id: d.id } });
    const t = fresh.data as unknown as TriviaData;
    let served = t.served[side];
    const answered = t.answers[side].length;
    if (answered >= t.questionIds.length) return { done: true as const };
    // a served question whose time ran out counts as a miss
    if (served && served.index === answered && now.getTime() - Date.parse(served.at) > ACCEPT_MS) {
      t.answers[side].push({ index: served.index, raw: null, answer: null, answerId: null, tier: null, ms: TIMER_MS });
      served = null;
      if (t.answers[side].length >= t.questionIds.length) {
        await tx.duel.update({ where: { id: d.id }, data: { data: json(t) } });
        const resolved = await maybeResolveTrivia(tx, { ...fresh, data: json(t) } as Duel);
        return { done: true as const, resolved };
      }
    }
    const index = t.answers[side].length;
    if (!served || served.index !== index) served = { index, at: now.toISOString(), tries: 0 };
    t.served[side] = served;
    await tx.duel.update({ where: { id: d.id }, data: { data: json(t) } });
    const q = await tx.question.findUniqueOrThrow({ where: { id: t.questionIds[index] }, select: { prompt: true, difficulty: true, grade: true } });
    return { done: false as const, index, rounds: t.questionIds.length, prompt: q.prompt, difficulty: q.difficulty, grade: q.grade, msLeft: Math.max(0, Date.parse(served.at) + TIMER_MS - now.getTime()), timerMs: TIMER_MS };
  });
}

export async function answerDuelQuestion(me: Character, duelId: string, index: number, raw: string, giveUp = false, now = new Date()) {
  const { d, side } = await loadDuel(me, duelId);
  if (d.mode !== "trivia" || d.status !== "open") throw new HttpError(409, "That duel isn't open.");
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`duel:${d.id}`}))`;
    const fresh = await tx.duel.findUniqueOrThrow({ where: { id: d.id } });
    const t = fresh.data as unknown as TriviaData;
    const served = t.served[side];
    if (!served || served.index !== index || t.answers[side].length !== index) throw new HttpError(409, "That question isn't open.");
    const elapsed = now.getTime() - Date.parse(served.at);
    const timedOut = elapsed > ACCEPT_MS;
    const text = raw.trim().slice(0, 120);
    const q = await tx.question.findUniqueOrThrow({ where: { id: t.questionIds[index] }, include: { answers: true } });
    const m = !timedOut && text ? matchAnswer(text, q.answers.map((a) => ({ id: a.id, canonical: a.canonical, aliases: a.aliases }))) : { kind: "none" as const };
    const hit = m.kind === "exact" || m.kind === "fuzzy" ? q.answers.find((a) => a.id === m.answerId)! : null;
    if (!hit && !timedOut && !giveUp && text) {
      served.tries++;
      await tx.duel.update({ where: { id: d.id }, data: { data: json(t) } });
      if (served.tries < TRIVIA.maxTries) return { retry: true as const, message: m.kind === "ambiguous" ? "Close to more than one answer — be more specific!" : "Not on the list — try again!" };
    }
    const ans: DuelAnswer = { index, raw: text || null, answer: hit?.canonical ?? null, answerId: hit?.id ?? null, tier: (hit?.tier as Tier | null) ?? null, ms: hit ? Math.min(TIMER_MS, elapsed) : TIMER_MS };
    t.answers[side].push(ans);
    t.served[side] = null;
    await tx.duel.update({ where: { id: d.id }, data: { data: json(t) } });
    const resolved = await maybeResolveTrivia(tx, { ...fresh, data: json(t) } as Duel);
    return { retry: false as const, answer: ans, done: t.answers[side].length >= t.questionIds.length, resolved };
  });
}

async function maybeResolveTrivia(tx: Tx, d: Duel) {
  const t = d.data as unknown as TriviaData;
  if (t.answers.challenger.length < t.questionIds.length || t.answers.opponent.length < t.questionIds.length) return null;
  return resolveDuel(tx, d);
}

// ───────────── results ─────────────

export async function resolveDuel(tx: Tx, d: Duel) {
  const t = d.data as unknown as TriviaData;
  const ids = [...t.answers.challenger, ...t.answers.opponent].map((x) => x.answerId).filter((x): x is string => !!x);
  const counts = await tx.answerDailyCount.groupBy({ by: ["answerId"], where: { answerId: { in: ids } }, _sum: { count: true } });
  const picks = Object.fromEntries(counts.map((c) => [c.answerId, c._sum.count ?? 0]));
  const w = triviaWinner(t.answers.challenger, t.answers.opponent, t.questionIds.length, picks).winner;
  const winnerId = w === "a" ? d.challengerId : w === "b" ? d.opponentId : null;
  const loserId = winnerId === d.challengerId ? d.opponentId : winnerId === d.opponentId ? d.challengerId : null;
  let delta = 0;
  if (winnerId && loserId) {
    const mode: DuelMode = "trivia";
    const [rw, rl] = await Promise.all([ratingOf(tx, winnerId, mode), ratingOf(tx, loserId, mode)]);
    const next = elo(rw.rating, rl.rating);
    delta = next.winner - rw.rating;
    await tx.arenaRating.upsert({ where: { characterId_mode: { characterId: winnerId, mode } }, create: { characterId: winnerId, mode, rating: next.winner, wins: 1 }, update: { rating: next.winner, wins: { increment: 1 } } });
    await tx.arenaRating.upsert({ where: { characterId_mode: { characterId: loserId, mode } }, create: { characterId: loserId, mode, rating: next.loser, losses: 1 }, update: { rating: next.loser, losses: { increment: 1 } } });
  }
  // an old wagered duel: everyone gets their stake back (no prizes any more)
  await refundWager(tx, d);
  await tx.duel.update({ where: { id: d.id }, data: { status: "done", winnerId, ratingDelta: delta, finishedAt: new Date() } });
  return { winnerId, ratingDelta: delta };
}

/** Head-to-head records for a profile page. */
export async function rivalries(characterId: string) {
  const duels = await db.duel.findMany({ where: { status: "done", OR: [{ challengerId: characterId }, { opponentId: characterId }] }, select: { challengerId: true, opponentId: true, winnerId: true } });
  const rec = new Map<string, { w: number; l: number }>();
  for (const d of duels) {
    const foe = d.challengerId === characterId ? d.opponentId : d.challengerId;
    const r = rec.get(foe) ?? { w: 0, l: 0 };
    if (d.winnerId === characterId) r.w++;
    else if (d.winnerId) r.l++;
    rec.set(foe, r);
  }
  const names = new Map((await db.character.findMany({ where: { id: { in: [...rec.keys()] } }, select: { id: true, name: true } })).map((c) => [c.id, c.name]));
  const rows = [...rec.entries()].map(([id, r]) => ({ id, name: names.get(id) ?? "?", ...r })).sort((a, b) => b.w + b.l - (a.w + a.l));
  return rows.map((r, i) => ({ ...r, rival: i === 0 && r.w + r.l > 0 }));
}
