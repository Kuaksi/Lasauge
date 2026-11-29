import "server-only";
import { randomInt } from "node:crypto";
import { parseAppearance } from "@/lib/character/appearance";
import { fromDbClass } from "@/lib/character/classes";
import { replay, type InputLog } from "@/lib/combat/engine";
import { buildProfile } from "@/lib/combat/profile";
import { BOSS_FIRST_CLEAR_TIER, TOTAL_STAGES, ZONES, stageSpec } from "@/lib/combat/stages";
import { generateItem } from "@/lib/gear/items";
import { TIERS, rollDropTier, unlockedSlots, type Tier } from "@/lib/game/config";
import { dayKeyFor } from "@/lib/time/day";
import type { Character } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { equippedTiers, staminaFor } from "./character";
import { db } from "./db";
import { applyXp } from "./progression";
import { itemView } from "./run";

/** Answer-tier "luck" that battle drops roll from, by zone (see DROP_TABLE — Mythic stays super rare). */
const ZONE_DROP_BASE: Tier[] = ["common", "uncommon", "rare", "epic", "legendary"];
const DROP_CHANCE = 0.25;

async function serverProfile(character: Character) {
  const equipped = await db.item.findMany({ where: { characterId: character.id, equipped: true } });
  return buildProfile(character.name, fromDbClass(character.class), character.level, equipped, character.talents, character.activePetId);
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

/** Other real players' heroes to fill the arena as cosmetic "echoes". */
async function echoesFor(character: Character, stageId: number) {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT c.id FROM "Character" c WHERE c.id <> ${character.id}
    ORDER BY abs(c."highestStage" - ${stageId}) + random() * 10 LIMIT 24`;
  if (!rows.length) return [];
  const chars = await db.character.findMany({ where: { id: { in: rows.map((r) => r.id) } }, include: { items: { where: { equipped: true }, select: { slot: true, tier: true, equipped: true } } } });
  return chars.map((c) => ({ name: c.name, cls: fromDbClass(c.class), appearance: parseAppearance(c.appearance), gear: equippedTiers(c.items), level: c.level }));
}

export async function startBattle(character: Character, stageId: number) {
  if (stageId < 1 || stageId > TOTAL_STAGES) throw new HttpError(400, "No such stage.");
  if (stageId > character.highestStage + 1) throw new HttpError(403, "Clear the previous stage first.");
  const today = dayKeyFor();
  const seed = randomInt(1, 2 ** 31 - 1);
  const attempt = await db.$transaction(async (tx) => {
    const c = await tx.character.findUniqueOrThrow({ where: { id: character.id } });
    const st = staminaFor(c, today);
    if (st.remaining < 1) throw new HttpError(400, "Out of stamina for today. It refills at midnight Eastern — or score more trivia points for bonus attempts.");
    await tx.character.update({
      where: { id: c.id },
      data: { staminaDay: today, staminaSpentHalves: st.spentHalves + 2, staminaBonus: c.staminaDay === today ? c.staminaBonus : 0 },
    });
    return tx.battleAttempt.create({ data: { characterId: c.id, stageId, seed, inputLog: [], result: "pending" } });
  });
  const [profile, echoes] = await Promise.all([serverProfile(character), echoesFor(character, stageId)]);
  return { attemptId: attempt.id, seed, stageId, profile, echoes };
}

const MAX_INPUTS = 200;

export async function finishBattle(character: Character, attemptId: string, inputs: InputLog) {
  if (inputs.length > MAX_INPUTS) throw new HttpError(400, "Input log too long.");
  const attempt = await db.battleAttempt.findFirst({ where: { id: attemptId, characterId: character.id } });
  if (!attempt) throw new HttpError(404, "Battle not found.");
  if (attempt.result !== "pending") throw new HttpError(409, "Battle already finished.");
  if (Date.now() - attempt.createdAt.getTime() > 30 * 60_000) throw new HttpError(410, "That battle expired.");

  const fresh = await db.character.findUniqueOrThrow({ where: { id: character.id } });
  const profile = await serverProfile(fresh);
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
      return { result: "loss" as const, verified: true, turns: sim.turns, rewards: null, drops: [], levelUp: null, firstClear: false };
    }

    const firstClear = !(await tx.stageProgress.findUnique({ where: { characterId_stageId: { characterId: c.id, stageId: stage.id } } }));
    await tx.stageProgress.upsert({
      where: { characterId_stageId: { characterId: c.id, stageId: stage.id } },
      create: { characterId: c.id, stageId: stage.id, bestTicks: sim.turns },
      update: { bestTicks: { set: sim.turns } },
    });
    const mult = firstClear ? 1 : 0.5;
    const rewards = { xp: Math.round(stage.rewards.xp * mult), essence: Math.round(stage.rewards.essence * mult), gold: Math.round(stage.rewards.gold * mult) };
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
      const gen = generateItem({ cls, slot, tier: BOSS_FIRST_CLEAR_TIER[zoneIdx], itemLevel: xp.level });
      drops.push(await tx.item.create({ data: { characterId: c.id, ...gen, stats: gen.stats, source: "boss" } }));
    }
    if (Math.random() < DROP_CHANCE) {
      const slot = slots[randomInt(0, slots.length)];
      const tier = rollDropTier(ZONE_DROP_BASE[zoneIdx]);
      const gen = generateItem({ cls, slot, tier: TIERS.includes(tier) ? tier : "common", itemLevel: xp.level });
      drops.push(await tx.item.create({ data: { characterId: c.id, ...gen, stats: gen.stats, source: "battle" } }));
    }
    return {
      result: "win" as const,
      verified: true,
      turns: sim.turns,
      rewards,
      drops: drops.map((d) => itemView(d, cls)),
      levelUp: xp.levelsGained ? { from: c.level, to: xp.level } : null,
      firstClear,
    };
  });
}
