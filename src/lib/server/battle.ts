import "server-only";
import { blessingPct, blessingsFor, captureChance } from "@/lib/game/blessings";
import { parseAppearance } from "@/lib/character/appearance";
import { RACES } from "@/lib/character/races";
import { createDrop } from "./drops";
import { randomInt } from "node:crypto";
import { fromDbClass } from "@/lib/character/classes";
import { replay, type InputLog } from "@/lib/combat/engine";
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
  const profile = await serverProfile(character);
  return { attemptId: attempt.id, seed: attempt.seed, stageId, profile, echoes: [] };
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
