import "server-only";
import { fromDbClass } from "@/lib/character/classes";
import { ARENA } from "@/lib/arena/config";
import { triviaWinner, type DuelAnswer } from "@/lib/arena/trivia";
import { LIVE } from "@/lib/live/config";
import { TRIVIA, type Tier } from "@/lib/game/config";
import { matchAnswer } from "@/lib/trivia/normalize";
import type { Character, Prisma } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { challenge as createChallenge, resolveDuel } from "./arena";
import { db } from "./db";
import { equippedTiers } from "./character";
import { parseAppearance } from "@/lib/character/appearance";

type Tx = Prisma.TransactionClient;
const json = (v: unknown) => JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
const TIMER_MS = ARENA.triviaSeconds * 1000;
const GRACE_MS = TRIVIA.graceSeconds * 1000;

// ───────────── presence ─────────────

export const isOnline = (lastSeenAt: Date | null | undefined, now = Date.now()) => !!lastSeenAt && now - lastSeenAt.getTime() < LIVE.onlineMs;

/** Heartbeat: mark me online; tell me about live duel invites. */
export async function heartbeat(me: Character, now = new Date()) {
  await db.character.update({ where: { id: me.id }, data: { lastSeenAt: now } });
  const invites = await db.duel.findMany({ where: { opponentId: me.id, status: "open", accepted: false, createdAt: { gt: new Date(now.getTime() - LIVE.inviteMs) } }, orderBy: { createdAt: "desc" }, take: 5 });
  const live = invites.filter((d) => (d.data as { live?: unknown }).live);
  const names = new Map((await db.character.findMany({ where: { id: { in: live.map((d) => d.challengerId) } }, select: { id: true, name: true } })).map((c) => [c.id, c.name]));
  return { liveInvites: live.map((d) => ({ id: d.id, from: names.get(d.challengerId) ?? "?" })) };
}

// ───────────── Live Trivia Duel ─────────────

interface LiveTrivia {
  questionIds: string[];
  answers: { challenger: DuelAnswer[]; opponent: DuelAnswer[] };
  served: Record<string, null>;
  live: { round: number; startAt: string | null; endedAt: string | null; rematchBy: string[]; rematchId: string | null };
}

export async function inviteLive(me: Character, opponentId: string) {
  const foe = await db.character.findUnique({ where: { id: opponentId } });
  if (!foe) throw new HttpError(404, "No such player.");
  if (!isOnline(foe.lastSeenAt)) throw new HttpError(409, `${foe.name} isn't online right now.`);
  const { id } = await createChallenge(me, { opponentId, mode: "trivia" });
  const d = await db.duel.findUniqueOrThrow({ where: { id } });
  const data = { ...(d.data as object), live: { round: 0, startAt: null, endedAt: null, rematchBy: [], rematchId: null } };
  await db.duel.update({ where: { id }, data: { data: json(data), expiresAt: new Date(Date.now() + LIVE.inviteMs) } });
  return { id };
}

/** Advance the synchronized round clock (idempotent; called on every poll/answer under a lock). */
async function tick(tx: Tx, id: string, now: Date) {
  const d = await tx.duel.findUniqueOrThrow({ where: { id } });
  const t = d.data as unknown as LiveTrivia;
  if (!t.live || d.status !== "open" || !d.accepted) return d;
  const L = t.live;
  let changed = false;
  if (!L.startAt) {
    L.startAt = new Date(now.getTime() + LIVE.countdownMs).toISOString();
    changed = true;
  }
  const rounds = t.questionIds.length;
  for (let guard = 0; guard < rounds + 1 && L.round < rounds; guard++) {
    const start = Date.parse(L.startAt!);
    const deadline = start + TIMER_MS + GRACE_MS;
    const has = (side: "challenger" | "opponent") => t.answers[side].some((a) => a.index === L.round);
    if (!L.endedAt) {
      if (has("challenger") && has("opponent")) L.endedAt = now.toISOString();
      else if (now.getTime() > deadline) {
        for (const side of ["challenger", "opponent"] as const) if (!has(side)) t.answers[side].push({ index: L.round, raw: null, answer: null, answerId: null, tier: null, ms: TIMER_MS });
        L.endedAt = new Date(deadline).toISOString();
      } else break;
      changed = true;
    }
    const next = Date.parse(L.endedAt) + LIVE.revealMs;
    if (now.getTime() < next) break;
    L.round++;
    L.endedAt = null;
    // fixed schedule: the next question appears a countdown after the reveal, for both players alike
    L.startAt = new Date(next + (L.round < rounds ? LIVE.countdownMs : 0)).toISOString();
    changed = true;
  }
  if (!changed) return d;
  const updated = await tx.duel.update({ where: { id }, data: { data: json(t) } });
  if (L.round >= rounds) {
    await resolveDuel(tx, updated);
    return tx.duel.findUniqueOrThrow({ where: { id } });
  }
  return updated;
}

export async function liveTriviaState(me: Character, id: string, now = new Date()) {
  const d0 = await db.duel.findUnique({ where: { id } });
  if (!d0 || (d0.challengerId !== me.id && d0.opponentId !== me.id)) throw new HttpError(404, "No such duel.");
  const d = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`duel:${id}`}))`;
    return tick(tx, id, now);
  });
  await db.character.update({ where: { id: me.id }, data: { lastSeenAt: now } });
  const t = d.data as unknown as LiveTrivia;
  if (!t.live) throw new HttpError(404, "That isn't a live duel.");
  const side = d.challengerId === me.id ? "challenger" : "opponent";
  const other = side === "challenger" ? "opponent" : "challenger";
  const foe = await db.character.findUniqueOrThrow({ where: { id: side === "challenger" ? d.opponentId : d.challengerId }, include: { items: { where: { equipped: true } } } });
  const L = t.live;
  const rounds = t.questionIds.length;
  const startAt = L?.startAt ? Date.parse(L.startAt) : null;
  const phase = d.status === "done" ? "done" : d.status !== "open" ? d.status : !d.accepted ? "invited" : L.round >= rounds ? "done" : startAt && now.getTime() < startAt ? "countdown" : L.endedAt ? "reveal" : "question";
  const revealedUpTo = phase === "reveal" ? L.round : phase === "done" ? rounds - 1 : L.round - 1;
  const q = phase === "question" || phase === "reveal" ? await db.question.findUnique({ where: { id: t.questionIds[L.round] }, select: { prompt: true } }) : null;
  const prompts = await db.question.findMany({ where: { id: { in: t.questionIds.slice(0, Math.max(0, revealedUpTo + 1)) } }, select: { id: true, prompt: true } });
  const score = triviaWinner(t.answers.challenger.filter((a) => a.index <= revealedUpTo), t.answers.opponent.filter((a) => a.index <= revealedUpTo), revealedUpTo + 1);
  const mineFirst = side === "challenger";
  return {
    id: d.id,
    phase,
    round: Math.min(L?.round ?? 0, rounds - 1),
    rounds,
    side,
    foe: { id: foe.id, name: foe.name, cls: fromDbClass(foe.class), appearance: parseAppearance(foe.appearance), gear: equippedTiers(foe.items), online: isOnline(foe.lastSeenAt, now.getTime()) },
    prompt: q?.prompt ?? null,
    msUntilStart: startAt ? Math.max(0, startAt - now.getTime()) : null,
    msLeft: startAt && phase === "question" ? Math.max(0, startAt + TIMER_MS - now.getTime()) : 0,
    iAnswered: t.answers[side].some((a) => a.index === L?.round),
    foeAnswered: t.answers[other].some((a) => a.index === L?.round),
    revealed: Array.from({ length: Math.max(0, revealedUpTo + 1) }, (_, i) => ({
      index: i,
      prompt: prompts.find((p) => p.id === t.questionIds[i])?.prompt ?? "",
      mine: t.answers[side].find((a) => a.index === i) ?? null,
      theirs: t.answers[other].find((a) => a.index === i) ?? null,
      result: score.results[i] === 0 ? "tie" : (score.results[i] < 0) === mineFirst ? "me" : "foe",
    })),
    score: { me: mineFirst ? score.scoreA : score.scoreB, foe: mineFirst ? score.scoreB : score.scoreA },
    winner: d.winnerId ? (d.winnerId === me.id ? "me" : "foe") : null,
    ratingDelta: d.ratingDelta,
    rematchId: L?.rematchId ?? null,
    rematchAsked: L?.rematchBy ?? [],
  };
}

export async function answerLive(me: Character, id: string, round: number, raw: string, now = new Date()) {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`duel:${id}`}))`;
    const d = await tick(tx, id, now);
    if (d.challengerId !== me.id && d.opponentId !== me.id) throw new HttpError(404, "No such duel.");
    const t = d.data as unknown as LiveTrivia;
    const side = d.challengerId === me.id ? "challenger" : "opponent";
    const L = t.live;
    if (d.status !== "open" || !L?.startAt || L.round !== round || L.endedAt || now.getTime() < Date.parse(L.startAt)) throw new HttpError(409, "That question isn't open.");
    if (t.answers[side].some((a) => a.index === round)) throw new HttpError(409, "You already answered.");
    const text = raw.trim().slice(0, 120);
    const q = await tx.question.findUniqueOrThrow({ where: { id: t.questionIds[round] }, include: { answers: true } });
    const m = text ? matchAnswer(text, q.answers.map((a) => ({ id: a.id, canonical: a.canonical, aliases: a.aliases }))) : { kind: "none" as const };
    const hit = m.kind === "exact" || m.kind === "fuzzy" ? q.answers.find((a) => a.id === m.answerId)! : null;
    if (!hit) return { retry: true as const, message: m.kind === "ambiguous" ? "Close to more than one answer — be more specific!" : "Not on the list — try again!" };
    t.answers[side].push({ index: round, raw: text, answer: hit.canonical, answerId: hit.id, tier: (hit.tier as Tier | null) ?? null, ms: Math.min(TIMER_MS, now.getTime() - Date.parse(L.startAt)) });
    await tx.duel.update({ where: { id }, data: { data: json(t) } });
    await tick(tx, id, now);
    return { retry: false as const, answer: hit.canonical, tier: hit.tier };
  });
}

/** Both players press Rematch → a new live duel starts right away. */
export async function rematchLive(me: Character, id: string) {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`duel:${id}`}))`;
    const d = await tx.duel.findUniqueOrThrow({ where: { id } });
    if (d.challengerId !== me.id && d.opponentId !== me.id) throw new HttpError(404, "No such duel.");
    const t = d.data as unknown as LiveTrivia;
    if (d.status !== "done" || !t.live) throw new HttpError(409, "Finish this duel first.");
    if (t.live.rematchId) return { rematchId: t.live.rematchId };
    t.live.rematchBy = [...new Set([...t.live.rematchBy, me.id])];
    if (t.live.rematchBy.length === 2) {
      const challenger = await tx.character.findUniqueOrThrow({ where: { id: d.opponentId } });
      // reuse the normal challenge creation outside this transaction afterwards
      await tx.duel.update({ where: { id }, data: { data: json(t) } });
      const { id: next } = await inviteLiveInternal(challenger, d.challengerId);
      t.live.rematchId = next;
      await tx.duel.update({ where: { id }, data: { data: json(t) } });
      await tx.duel.update({ where: { id: next }, data: { accepted: true } });
      return { rematchId: next };
    }
    await tx.duel.update({ where: { id }, data: { data: json(t) } });
    return { rematchId: null };
  });
}

async function inviteLiveInternal(me: Character, opponentId: string) {
  const { id } = await createChallenge(me, { opponentId, mode: "trivia" });
  const d = await db.duel.findUniqueOrThrow({ where: { id } });
  await db.duel.update({ where: { id }, data: { data: json({ ...(d.data as object), live: { round: 0, startAt: null, endedAt: null, rematchBy: [], rematchId: null } }), expiresAt: new Date(Date.now() + LIVE.inviteMs) } });
  return { id };
}
