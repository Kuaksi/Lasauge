import "server-only";
import { randomInt } from "node:crypto";
import { parseAppearance } from "@/lib/character/appearance";
import { fromDbClass } from "@/lib/character/classes";
import { ARENA } from "@/lib/arena/config";
import { triviaWinner, type DuelAnswer } from "@/lib/arena/trivia";
import { Battle, choose, type Action, type BattleEvent } from "@/lib/combat/engine";
import { RAID, fightsPerDayFor, phaseFor, raidBossById, type SupportKind } from "@/lib/raid/config";
import { FIGHT_HP, raidProfile, raidStage, type RaidSetup } from "@/lib/raid/fight";
import { LIVE } from "@/lib/live/config";
import { TRIVIA, type Tier } from "@/lib/game/config";
import { matchAnswer } from "@/lib/trivia/normalize";
import { dayKeyFor } from "@/lib/time/day";
import type { Character, Item, Prisma } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { challenge as createChallenge, resolveDuel } from "./arena";
import { equippedTiers } from "./character";
import { db } from "./db";
import { activeBuffs, applyDamage, ensureRaid, giveRaidXp, heroProfile, tierStageOf } from "./raid";

type Tx = Prisma.TransactionClient;
const json = (v: unknown) => JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
const TIMER_MS = ARENA.triviaSeconds * 1000;
const GRACE_MS = TRIVIA.graceSeconds * 1000;

// ───────────── presence ─────────────

export const isOnline = (lastSeenAt: Date | null | undefined, now = Date.now()) => !!lastSeenAt && now - lastSeenAt.getTime() < LIVE.onlineMs;

/** Heartbeat: mark me online; tell me about live invites and open raid lobbies. */
export async function heartbeat(me: Character, now = new Date()) {
  await db.character.update({ where: { id: me.id }, data: { lastSeenAt: now } });
  const [invites, lobbies] = await Promise.all([
    db.duel.findMany({ where: { opponentId: me.id, status: "open", accepted: false, createdAt: { gt: new Date(now.getTime() - LIVE.inviteMs) } }, orderBy: { createdAt: "desc" }, take: 5 }),
    db.raidSession.count({ where: { status: "lobby", createdAt: { gt: new Date(now.getTime() - 60 * 60_000) } } }),
  ]);
  const live = invites.filter((d) => (d.data as { live?: unknown }).live);
  const names = new Map((await db.character.findMany({ where: { id: { in: live.map((d) => d.challengerId) } }, select: { id: true, name: true } })).map((c) => [c.id, c.name]));
  return { liveInvites: live.map((d) => ({ id: d.id, from: names.get(d.challengerId) ?? "?" })), raidLobbies: lobbies };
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
  const { id } = await createChallenge(me, { opponentId, mode: "trivia", fair: false, wager: 0 });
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
  const foe = await db.character.findUniqueOrThrow({ where: { id: side === "challenger" ? d.opponentId : d.challengerId } });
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
    foe: { id: foe.id, name: foe.name, cls: fromDbClass(foe.class), online: isOnline(foe.lastSeenAt, now.getTime()) },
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
  const { id } = await createChallenge(me, { opponentId, mode: "trivia", fair: false, wager: 0 });
  const d = await db.duel.findUniqueOrThrow({ where: { id } });
  await db.duel.update({ where: { id }, data: { data: json({ ...(d.data as object), live: { round: 0, startAt: null, endedAt: null, rematchBy: [], rematchId: null } }), expiresAt: new Date(Date.now() + LIVE.inviteMs) } });
  return { id };
}

// ───────────── Live Raid Night ─────────────

type Inputs = Record<string, Action[]>;

export async function openLobbies(me: Character) {
  const raid = await ensureRaid();
  const sessions = await db.raidSession.findMany({ where: { raidId: raid.id, status: { in: ["lobby", "active"] }, createdAt: { gt: new Date(Date.now() - 2 * 60 * 60_000) } }, orderBy: { createdAt: "desc" } });
  const ids = [...new Set(sessions.flatMap((s) => s.players))];
  const names = new Map((await db.character.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((c) => [c.id, c.name]));
  return sessions.map((s) => ({ id: s.id, status: s.status, host: names.get(s.hostId) ?? "?", players: s.players.map((p) => names.get(p) ?? "?"), joined: s.players.includes(me.id), full: s.players.length >= LIVE.raidMaxPlayers }));
}

export async function createLobby(me: Character) {
  const raid = await ensureRaid();
  if (raid.status !== "active") throw new HttpError(409, "The raid is over for this week.");
  await requireFightLeft(me.id, raid.id);
  const s = await db.raidSession.create({ data: { raidId: raid.id, hostId: me.id, players: [me.id] } });
  return { id: s.id };
}

async function requireFightLeft(characterId: string, raidId: string) {
  const used = await db.raidFight.count({ where: { raidId, characterId, dayKey: dayKeyFor() } });
  const raid = await db.raid.findUniqueOrThrow({ where: { id: raidId }, select: { bossId: true } });
  const perDay = fightsPerDayFor(raid.bossId);
  if (used >= perDay) throw new HttpError(400, `You've used your ${perDay} raid fights today.`);
}

export async function joinLobby(me: Character, id: string) {
  const s0 = await db.raidSession.findUnique({ where: { id } });
  if (!s0) throw new HttpError(404, "No such lobby.");
  await requireFightLeft(me.id, s0.raidId);
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`raidnight:${id}`}))`;
    const s = await tx.raidSession.findUniqueOrThrow({ where: { id } });
    if (s.players.includes(me.id)) return { ok: true };
    if (s.status !== "lobby") throw new HttpError(409, "That raid night already started.");
    if (s.players.length >= LIVE.raidMaxPlayers) throw new HttpError(409, "That lobby is full.");
    await tx.raidSession.update({ where: { id }, data: { players: [...s.players, me.id] } });
    return { ok: true };
  });
}

export async function leaveLobby(me: Character, id: string) {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`raidnight:${id}`}))`;
    const s = await tx.raidSession.findUniqueOrThrow({ where: { id } });
    if (s.status !== "lobby") throw new HttpError(409, "The fight already started — your ghost will fight on.");
    const players = s.players.filter((p) => p !== me.id);
    if (!players.length) await tx.raidSession.update({ where: { id }, data: { status: "done", players, finishedAt: new Date() } });
    else await tx.raidSession.update({ where: { id }, data: { players, hostId: s.hostId === me.id ? players[0] : s.hostId } });
    return { ok: true };
  });
}

/** Host starts: every player spends one raid fight; all fight the boss in the same phase with the same buffs. */
export async function startNight(me: Character, id: string, now = new Date()) {
  const s0 = await db.raidSession.findUnique({ where: { id } });
  if (!s0) throw new HttpError(404, "No such lobby.");
  if (s0.hostId !== me.id) throw new HttpError(403, "Only the host can start.");
  const raid = await db.raid.findUniqueOrThrow({ where: { id: s0.raidId } });
  if (raid.status !== "active") throw new HttpError(409, "The raid is over for this week.");
  const buffs = [...new Set((await activeBuffs(raid.id, now)).map((b) => b.kind as SupportKind))];
  const phase = phaseFor(Number(raid.hp), Number(raid.maxHp));
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`raidnight:${id}`}))`;
    const s = await tx.raidSession.findUniqueOrThrow({ where: { id } });
    if (s.status !== "lobby") return { ok: true };
    const fights: Record<string, string> = {};
    const players: string[] = [];
    for (const pid of s.players) {
      const c = await tx.character.findUniqueOrThrow({ where: { id: pid } });
      const used = await tx.raidFight.count({ where: { raidId: raid.id, characterId: pid, dayKey: dayKeyFor(now) } });
      if (used >= fightsPerDayFor(raid.bossId)) continue;
      const setup: RaidSetup = { bossId: raid.bossId, phase, buffs, tierStage: tierStageOf(c) };
      const f = await tx.raidFight.create({ data: { raidId: raid.id, characterId: pid, dayKey: dayKeyFor(now), seed: randomInt(1, 2 ** 31 - 1), setup: { ...setup, live: true } } });
      fights[pid] = f.id;
      players.push(pid);
    }
    if (!players.length) throw new HttpError(409, "Nobody has raid fights left today.");
    await tx.raidSession.update({ where: { id }, data: { status: "active", players, fights, inputs: Object.fromEntries(players.map((p) => [p, []])), pending: {}, round: 0, roundStartedAt: now } });
    await tx.raidLog.create({ data: { raidId: raid.id, kind: "support", text: `🔥 Live Raid Night: ${players.length} heroes charge in together (+25% damage)!` } });
    return { ok: true };
  });
}

interface Fighter { id: string; c: Character & { items: Item[] }; battle: Battle; lastEvents: BattleEvent[] }

/** Rebuild every player's battle from seed + inputs (deterministic), capturing the last round's events. */
async function rebuild(sessionId: string) {
  const s = await db.raidSession.findUniqueOrThrow({ where: { id: sessionId } });
  const fightsMap = s.fights as Record<string, string>;
  const inputs = s.inputs as unknown as Inputs;
  const fights = await db.raidFight.findMany({ where: { id: { in: Object.values(fightsMap) } } });
  const chars = await db.character.findMany({ where: { id: { in: s.players } }, include: { items: { where: { equipped: true } } } });
  const out: Fighter[] = [];
  for (const pid of s.players) {
    const f = fights.find((x) => x.id === fightsMap[pid]);
    const c = chars.find((x) => x.id === pid);
    if (!f || !c) continue;
    const setup = f.setup as unknown as RaidSetup;
    const battle = new Battle(f.seed, raidStage(setup), raidProfile(await heroProfile(c), setup));
    let last: BattleEvent[] = [];
    for (const a of inputs[pid] ?? []) if (!battle.over) last = battle.act(a);
    out.push({ id: pid, c, battle, lastEvents: last });
  }
  return { s, fighters: out };
}

/** Resolve the round if everyone acted (or time ran out — the AI plays for the missing). Idempotent. */
async function advance(sessionId: string, now: Date) {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`raidnight:${sessionId}`}))`;
    const { s, fighters } = await rebuild(sessionId);
    if (s.status !== "active") return;
    const alive = fighters.filter((f) => !f.battle.over);
    const pending = s.pending as Record<string, Action>;
    const timedOut = s.roundStartedAt && now.getTime() - s.roundStartedAt.getTime() > LIVE.raidRoundMs;
    if (alive.length && !timedOut && !alive.every((f) => pending[f.id])) return;
    const inputs = s.inputs as unknown as Inputs;
    const ghosts = new Set(s.ghosts);
    for (const f of alive) {
      let a = pending[f.id];
      if (!a) {
        a = choose(f.battle); // the ghost takes over
        ghosts.add(f.id);
      }
      inputs[f.id] = [...(inputs[f.id] ?? []), a];
      f.battle.act(a);
    }
    const done = fighters.every((f) => f.battle.over);
    await tx.raidSession.update({ where: { id: s.id }, data: { inputs: json(inputs), pending: {}, round: s.round + 1, roundStartedAt: now, ghosts: [...ghosts], ...(done ? { status: "done", finishedAt: now } : {}) } });
    if (done) {
      const fightsMap = s.fights as Record<string, string>;
      let total = 0;
      for (const f of fighters) {
        const dmg = Math.round(Math.max(0, FIGHT_HP - f.battle.boss.hp) * LIVE.raidBonus);
        await tx.raidFight.update({ where: { id: fightsMap[f.id] }, data: { status: "done", inputLog: inputs[f.id] ?? [], damage: BigInt(dmg) } });
        const res = await applyDamage(tx, s.raidId, f.c, dmg, "fight");
        if (res.dealt > 0) await giveRaidXp(tx, f.id, tierStageOf(f.c));
        total += res.dealt;
      }
      await tx.raidLog.create({ data: { raidId: s.raidId, kind: "fight", text: `🔥 Raid Night over: the group dealt ${total.toLocaleString("en-US")} together!` } });
    }
  });
}

export async function nightState(me: Character, sessionId: string, now = new Date()) {
  const s0 = await db.raidSession.findUnique({ where: { id: sessionId } });
  if (!s0) throw new HttpError(404, "No such raid night.");
  if (s0.status === "active") await advance(sessionId, now);
  await db.character.update({ where: { id: me.id }, data: { lastSeenAt: now } });
  const { s, fighters } = await rebuild(sessionId);
  const raid = await db.raid.findUniqueOrThrow({ where: { id: s.raidId } });
  const boss = raidBossById(raid.bossId);
  const pending = s.pending as Record<string, Action>;
  const lobbyPlayers = s.status === "lobby" ? await db.character.findMany({ where: { id: { in: s.players } }, include: { items: { where: { equipped: true } } } }) : [];
  const mine = fighters.find((f) => f.id === me.id);
  return {
    id: s.id,
    status: s.status,
    host: s.hostId === me.id,
    round: s.round,
    turnLimit: RAID.turnLimit,
    msLeft: s.roundStartedAt ? Math.max(0, s.roundStartedAt.getTime() + LIVE.raidRoundMs - now.getTime()) : 0,
    boss: { name: boss.name, sprite: boss.sprite, fallbackSprite: boss.fallbackSprite },
    raidHp: Number(raid.hp),
    raidMaxHp: Number(raid.maxHp),
    players:
      s.status === "lobby"
        ? lobbyPlayers.map((c) => ({ id: c.id, name: c.name, cls: fromDbClass(c.class), appearance: parseAppearance(c.appearance), gear: equippedTiers(c.items), hp: 1, maxHp: 1, damage: 0, over: false, acted: false, ghost: false, online: isOnline(c.lastSeenAt, now.getTime()), lastDamage: 0 }))
        : fighters.map((f) => ({
            id: f.id,
            name: f.c.name,
            cls: fromDbClass(f.c.class),
            appearance: parseAppearance(f.c.appearance),
            gear: equippedTiers(f.c.items),
            hp: Math.max(0, f.battle.hero.hp),
            maxHp: f.battle.hero.maxHp,
            damage: Math.round(Math.max(0, FIGHT_HP - f.battle.boss.hp) * LIVE.raidBonus),
            over: f.battle.over,
            acted: !!pending[f.id],
            ghost: s.ghosts.includes(f.id),
            online: isOnline(f.c.lastSeenAt, now.getTime()),
            lastDamage: Math.round(f.lastEvents.reduce((a, e) => a + (e.t === "dmg" && e.target === "boss" ? e.amount : 0), 0) * LIVE.raidBonus),
          })),
    me: mine
      ? {
          abilities: mine.battle.profile.abilities,
          cooldowns: [...mine.battle.hero.cooldowns],
          mp: Math.round(mine.battle.hero.mp),
          maxMp: mine.battle.hero.maxMp,
          potions: mine.battle.hero.potions,
          canUse: Object.fromEntries((["attack", "s0", "s1", "s2", "s3", "defend", "potion"] as Action[]).map((a) => [a, mine.battle.canUse(a)])),
          charging: mine.battle.boss.charging,
          picked: pending[me.id] ?? null,
          over: mine.battle.over,
        }
      : null,
  };
}

export async function nightAct(me: Character, sessionId: string, action: Action, now = new Date()) {
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`raidnight:${sessionId}`}))`;
    const s = await tx.raidSession.findUniqueOrThrow({ where: { id: sessionId } });
    if (s.status !== "active" || !s.players.includes(me.id)) throw new HttpError(409, "You're not in this fight.");
    const pending = s.pending as Record<string, Action>;
    if (pending[me.id]) return;
    pending[me.id] = action;
    // coming back means you're playing again, not your ghost
    await tx.raidSession.update({ where: { id: sessionId }, data: { pending: json(pending), ghosts: s.ghosts.filter((g) => g !== me.id) } });
  });
  await advance(sessionId, now);
  return nightState(me, sessionId, now);
}
