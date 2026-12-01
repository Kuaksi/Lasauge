import "server-only";
import { blessingPct, blessingsFor, captureChance } from "@/lib/game/blessings";
import { parseAppearance } from "@/lib/character/appearance";
import { RACES } from "@/lib/character/races";
import { createDrop } from "./drops";
import { randomInt } from "node:crypto";
import { fromDbClass } from "@/lib/character/classes";
import { TRIVIA_STRIKE, replay, type HeroProfile, type InputLog } from "@/lib/combat/engine";
import { matchAnswer } from "@/lib/trivia/normalize";
import { buildProfile } from "@/lib/combat/profile";
import { BOSS_FIRST_CLEAR_TIER, TOTAL_STAGES, ZONES, stageSpec } from "@/lib/combat/stages";
import { TIERS, rollDropTier, unlockedSlots, type Tier } from "@/lib/game/config";
import { dayKeyFor } from "@/lib/time/day";
import type { Character } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { staminaFor } from "./character";
import { db } from "./db";
import { capturePet } from "./pets";
import { applyXp } from "./progression";
import { itemView } from "./run";

/** Answer-tier "luck" that battle drops roll from, by zone (see DROP_TABLE — Mythic stays super rare). */
const ZONE_DROP_BASE: Tier[] = ["common", "uncommon", "rare", "epic", "legendary"];
const DROP_CHANCE = 0.25;

async function serverProfile(character: Character) {
  const equipped = await db.item.findMany({ where: { characterId: character.id, equipped: true } });
  return buildProfile(character.name, fromDbClass(character.class), character.level, equipped, character.talents, { race: parseAppearance(character.appearance).race, party: character.party, loadout: character.loadout, blessings: blessingsFor(character.blessings, dayKeyFor()) });
}

export async function battleMap(character: Character) {
  const progress = await db.stageProgress.findMany({ where: { characterId: character.id } });
  const profile = await serverProfile(character);
  const cleared = new Map(progress.map((p) => [p.stageId, p]));
  return {
    highestStage: character.highestStage,
    stamina: staminaFor(character),
    power: profile.stats.power,
    zones: ZONES.map((z) => ({
      id: z.id,
      name: z.name,
      tagline: z.tagline,
      bg: z.bg,
      boss: z.boss.name,
      stages: Array.from({ length: 10 }, (_, i) => {
        const spec = stageSpec((z.id - 1) * 10 + i + 1);
        return {
          id: spec.id,
          name: spec.name,
          isBoss: spec.isBoss,
          cleared: cleared.has(spec.id),
          unlocked: spec.id <= character.highestStage + 1,
          recommendedPower: spec.recommendedPower,
          enemies: spec.enemies.map((e) => ({ name: e.def.name, sprite: e.def.sprite })),
        };
      }),
    })),
  };
}


export async function startBattle(character: Character, stageId: number) {
  if (stageId < 1 || stageId > TOTAL_STAGES) throw new HttpError(400, "No such stage.");
  if (stageId > character.highestStage + 1) throw new HttpError(403, "Clear the previous stage first.");
  const today = dayKeyFor();
  const seed = randomInt(1, 2 ** 31 - 1);
  const attempt = await db.$transaction(async (tx) => {
    // resume an unfinished attempt at this stage (reloads / double mounts don't cost stamina or re-roll the seed)
    const pending = await tx.battleAttempt.findFirst({ where: { characterId: character.id, stageId, result: "pending", createdAt: { gt: new Date(Date.now() - 25 * 60_000) } }, orderBy: { createdAt: "desc" } });
    if (pending) return pending;
    const c = await tx.character.findUniqueOrThrow({ where: { id: character.id } });
    const st = staminaFor(c, today);
    if (st.remaining < 1) throw new HttpError(400, "Out of stamina for today. It refills at midnight Eastern — or score more trivia points for bonus attempts.");
    await tx.character.update({
      where: { id: c.id },
      data: { staminaDay: today, staminaSpentHalves: st.spentHalves + 2, staminaBonus: c.staminaDay === today ? c.staminaBonus : 0 },
    });
    return tx.battleAttempt.create({ data: { characterId: c.id, stageId, seed, inputLog: [], result: "pending" } });
  });
  // Boss raids are solo, so friends can compare how far each of them gets on their own.
  const profile = withTrivia(await serverProfile(character), attempt.strikes);
  return { attemptId: attempt.id, seed: attempt.seed, stageId, profile, echoes: [] };
}

// ───────────── Trivia Strike: answer a question mid-fight to hit harder ─────────────

interface Strike { q: string; at: string; tier?: string | null; mult?: number; answer?: string | null }
const strikesOf = (raw: unknown): Strike[] => (Array.isArray(raw) ? (raw as Strike[]) : []);
/** multipliers of the strikes that were answered, in order — the engine consumes one per Trivia Strike */
const triviaMults = (raw: unknown) => strikesOf(raw).filter((s) => typeof s.mult === "number").map((s) => s.mult!);
function withTrivia(p: HeroProfile, strikes: unknown): HeroProfile {
  return { ...p, triviaStrike: true, triviaMults: triviaMults(strikes) };
}

async function pendingAttempt(character: Character, attemptId: string) {
  const a = await db.battleAttempt.findFirst({ where: { id: attemptId, characterId: character.id } });
  if (!a || a.result !== "pending") throw new HttpError(404, "Battle not found.");
  return a;
}

/** Serve a question for a Trivia Strike (the same one again if it's still open). */
export async function triviaQuestion(character: Character, attemptId: string, now = new Date()) {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`strike:${attemptId}`}))`;
    const a = await pendingAttempt(character, attemptId);
    let strikes = strikesOf(a.strikes);
    const open = strikes.at(-1);
    let cur = open && open.mult === undefined && now.getTime() - Date.parse(open.at) < TRIVIA_STRIKE.timerMs ? open : null;
    // an unanswered question that ran out is simply dropped (it never counts as a strike)
    strikes = strikes.filter((s) => s.mult !== undefined || s === cur);
    if (!cur) {
      if (triviaMults(strikes).length >= TRIVIA_STRIKE.max) throw new HttpError(409, "No Trivia Strikes left this fight.");
      if (strikes.length >= TRIVIA_STRIKE.max + 3) throw new HttpError(409, "No more questions this fight.");
      const today = await tx.dailySet.findMany({ where: { dayKey: dayKeyFor() }, select: { questionIds: true } });
      const skip = new Set([...today.flatMap((d) => d.questionIds), ...strikes.map((s) => s.q)]);
      const ids = (await tx.question.findMany({ where: { active: true, difficulty: { in: ["easy", "medium"] } }, select: { id: true } })).map((q) => q.id).filter((id) => !skip.has(id));
      if (!ids.length) throw new HttpError(409, "No questions available right now.");
      cur = { q: ids[randomInt(0, ids.length)], at: now.toISOString() };
      strikes.push(cur);
    }
    await tx.battleAttempt.update({ where: { id: a.id }, data: { strikes: strikes as never } });
    const q = await tx.question.findUniqueOrThrow({ where: { id: cur.q }, select: { prompt: true } });
    return { prompt: q.prompt, msLeft: Math.max(0, Date.parse(cur.at) + TRIVIA_STRIKE.timerMs - now.getTime()), timerMs: TRIVIA_STRIKE.timerMs };
  });
}

/** Grade the open Trivia Strike answer: the answer's rarity sets the hit multiplier. One try. */
export async function triviaAnswer(character: Character, attemptId: string, raw: string, now = new Date()) {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`strike:${attemptId}`}))`;
    const a = await pendingAttempt(character, attemptId);
    const strikes = strikesOf(a.strikes);
    const cur = strikes.at(-1);
    if (!cur || cur.mult !== undefined) throw new HttpError(409, "No question is open.");
    const late = now.getTime() - Date.parse(cur.at) > TRIVIA_STRIKE.timerMs + 1500;
    const text = raw.trim().slice(0, 120);
    const q = await tx.question.findUniqueOrThrow({ where: { id: cur.q }, include: { answers: true } });
    const m = !late && text ? matchAnswer(text, q.answers.map((x) => ({ id: x.id, canonical: x.canonical, aliases: x.aliases }))) : { kind: "none" as const };
    const hit = m.kind === "exact" || m.kind === "fuzzy" ? q.answers.find((x) => x.id === m.answerId) ?? null : null;
    cur.tier = (hit?.tier as string | null) ?? null;
    cur.answer = hit?.canonical ?? null;
    cur.mult = hit ? (TRIVIA_STRIKE.mult[hit.tier ?? "common"] ?? TRIVIA_STRIKE.mult.common) : TRIVIA_STRIKE.miss;
    await tx.battleAttempt.update({ where: { id: a.id }, data: { strikes: strikes as never } });
    // a few example answers so a miss still teaches something
    const examples = hit ? [] : q.answers.filter((x) => x.tier === "common" || x.tier === "uncommon").slice(0, 3).map((x) => x.canonical);
    return { correct: !!hit, tier: cur.tier, answer: cur.answer, mult: cur.mult, late, examples, mults: triviaMults(strikes) };
  });
}

const MAX_INPUTS = 200;

export async function finishBattle(character: Character, attemptId: string, inputs: InputLog) {
  if (inputs.length > MAX_INPUTS) throw new HttpError(400, "Input log too long.");
  const attempt = await db.battleAttempt.findFirst({ where: { id: attemptId, characterId: character.id } });
  if (!attempt) throw new HttpError(404, "Battle not found.");
  if (attempt.result !== "pending") throw new HttpError(409, "Battle already finished.");
  if (Date.now() - attempt.createdAt.getTime() > 30 * 60_000) throw new HttpError(410, "That battle expired.");

  const fresh = await db.character.findUniqueOrThrow({ where: { id: character.id } });
  const profile = withTrivia(await serverProfile(fresh), attempt.strikes);
  const stage = stageSpec(attempt.stageId);
  // Server-authoritative replay with the server's view of the hero's stats.
  const sim = replay(attempt.seed, stage, profile, inputs);
  const cls = fromDbClass(fresh.class);
  const today = dayKeyFor();

  return db.$transaction(async (tx) => {
    const claimed = await tx.battleAttempt.updateMany({ where: { id: attempt.id, result: "pending" }, data: { result: sim.result, verified: true, inputLog: inputs, ticks: sim.turns } });
    if (claimed.count === 0) throw new HttpError(409, "Battle already finished.");
    const c = await tx.character.findUniqueOrThrow({ where: { id: fresh.id } });
    if (sim.result === "loss") {
      // a loss only costs half an attempt: refund one half
      if (c.staminaDay === today && c.staminaSpentHalves > 0) await tx.character.update({ where: { id: c.id }, data: { staminaSpentHalves: { decrement: 1 } } });
      return { result: "loss" as const, verified: true, turns: sim.turns, rewards: null, drops: [], levelUp: null, firstClear: false, pet: null };
    }

    const firstClear = !(await tx.stageProgress.findUnique({ where: { characterId_stageId: { characterId: c.id, stageId: stage.id } } }));
    await tx.stageProgress.upsert({
      where: { characterId_stageId: { characterId: c.id, stageId: stage.id } },
      create: { characterId: c.id, stageId: stage.id, bestTicks: sim.turns },
      update: {},
    });
    if (!firstClear) await tx.stageProgress.updateMany({ where: { characterId: c.id, stageId: stage.id, bestTicks: { gt: sim.turns } }, data: { bestTicks: sim.turns, clearedAt: new Date() } });
    const fortune = 1 + blessingPct(blessingsFor(c.blessings, today), "fortune");
    const mult = (firstClear ? 1 : 0.5) * fortune;
    const rewards = { xp: Math.round(stage.rewards.xp * mult), essence: Math.round(stage.rewards.essence * mult), gold: Math.round(stage.rewards.gold * mult * (1 + (RACES[parseAppearance(c.appearance).race].bonus.goldPct ?? 0))) };
    const xp = applyXp(c.level, c.xp, rewards.xp);
    await tx.character.update({
      where: { id: c.id },
      data: {
        level: xp.level,
        xp: xp.xp,
        essence: { increment: rewards.essence },
        gold: { increment: rewards.gold },
        highestStage: Math.max(c.highestStage, stage.id),
      },
    });

    const drops = [];
    const slots = unlockedSlots(xp.level);
    const zoneIdx = stage.zone.id - 1;
    if (stage.isBoss && firstClear) {
      const slot = slots[randomInt(0, slots.length)];
      drops.push(await createDrop(tx, { characterId: c.id, cls, slot, tier: BOSS_FIRST_CLEAR_TIER[zoneIdx], itemLevel: xp.level, source: "boss" }));
    }
    if (Math.random() < DROP_CHANCE) {
      const slot = slots[randomInt(0, slots.length)];
      const tier = rollDropTier(ZONE_DROP_BASE[zoneIdx]);
      drops.push(await createDrop(tx, { characterId: c.id, cls, slot, tier: TIERS.includes(tier) ? tier : "common", itemLevel: xp.level, source: "battle" }));
    }
    // chance for the defeated monster to join as a pet — rarer the further into the campaign
    const pet = Math.random() < captureChance(stage.id, stage.isBoss) ? await capturePet(tx, c, stage.enemies[0].def.id) : null;
    return {
      result: "win" as const,
      verified: true,
      turns: sim.turns,
      rewards,
      drops: drops.map((d) => itemView(d, cls)),
      levelUp: xp.levelsGained ? { from: c.level, to: xp.level } : null,
      firstClear,
      pet,
    };
  });
}
