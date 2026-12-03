import "server-only";
import { randomInt } from "node:crypto";
import { fromDbClass } from "@/lib/character/classes";
import { parseAppearance } from "@/lib/character/appearance";
import { Battle, autoPlay, type HeroProfile, type InputLog } from "@/lib/combat/engine";
import type { StageSpec } from "@/lib/combat/stages";
import { buildProfile } from "@/lib/combat/profile";
import { TOTAL_STAGES } from "@/lib/combat/stages";
import { blessingsFor } from "@/lib/game/blessings";
import { SLOTS, unlockedSlots, type Tier } from "@/lib/game/config";
import { DAILY_RAID, DAILY_THEMES, RAID, RAID_PHASES, SUPPORT, SUPPORT_BY_KIND, TRIVIA_STRIKE, bossForWeek, dailyBossFor, dailyThemeFor, eventBossById, eventBossForWeek, fightsPerDayFor, lootTier, phaseFor, raidBossById, raidFightXp, raiderTitle, specialDropChance, type SupportKind } from "@/lib/raid/config";
import { LASAUGE_BY_ID } from "@/lib/gear/uniques";
import { applyXp } from "./progression";
import { FIGHT_HP, raidProfile, raidStage, type RaidSetup } from "@/lib/raid/fight";
import { addDays, dayKeyFor, daysBetween, startOfDay } from "@/lib/time/day";
import type { Character, Raid } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { db } from "./db";
import { createDrop } from "./drops";
import { itemView } from "./run";

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
/** Which raid a request is about: the weekly one (or its event boss) or today's daily raid. */
export type RaidWhich = "weekly" | "daily";
/** the longest input log a fight with this setup can have */
const maxInputs = (setup: RaidSetup) => (setup.turnLimit ?? RAID.turnLimit) + 5;
/** a raid's fight length */
const turnLimitFor = (kind: string) => (kind === "daily" ? DAILY_RAID.turnLimit : RAID.turnLimit);

/** Monday (day key) of the week containing `dayKey`. */
export function weekKeyFor(dayKey: string): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  const weekday = (new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay() + 6) % 7; // 0 = Monday
  return addDays(dayKey, -weekday);
}

export async function heroProfile(c: Character) {
  const equipped = await db.item.findMany({ where: { characterId: c.id, equipped: true } });
  return buildProfile(c.name, fromDbClass(c.class), c.level, equipped, c.talents, { race: parseAppearance(c.appearance).race, party: c.party, loadout: c.loadout, blessings: blessingsFor(c.blessings, dayKeyFor()) });
}

export const tierStageOf = (c: Pick<Character, "highestStage">) => Math.max(1, Math.min(TOTAL_STAGES, c.highestStage + 1));

/** Expected damage of one raid fight for a hero (average of a few auto-played fights). */
export async function estimateFightDamage(c: Character, bossId: string, turnLimit: number = RAID.turnLimit): Promise<number> {
  const profile = await heroProfile(c);
  const setup: RaidSetup = { bossId, phase: 0, buffs: [], tierStage: tierStageOf(c), turnLimit };
  const stage = raidStage(setup);
  const p = raidProfile(profile, setup);
  let sum = 0;
  for (const seed of [11, 22, 33]) sum += Math.max(0, FIGHT_HP - lastBossHp(seed, stage, p, autoPlay(seed, stage, p).inputs));
  return Math.round(sum / 3);
}

/** Replay a raid fight and return the boss's fight HP at the end. */
function lastBossHp(seed: number, stage: StageSpec, profile: HeroProfile, inputs: InputLog): number {
  const b = new Battle(seed, stage, profile);
  for (const a of inputs) if (!b.over) b.act(a);
  return b.boss.hp;
}

/** Close an expired raid (boss escapes) — idempotent. */
async function closeExpired(now: Date) {
  const expired = await db.raid.findMany({ where: { status: "active", deadline: { lte: now } } });
  for (const r of expired) {
    const done = await db.raid.updateMany({ where: { id: r.id, status: "active" }, data: { status: "escaped" } });
    if (done.count) await db.raidLog.create({ data: { raidId: r.id, kind: "escape", text: raidBossById(r.bossId).taunt } });
  }
}

/**
 * The raid everyone is fighting right now: this week's raid boss, or — once it's dead — this week's event boss
 * (if there is one), until the weekly reset.
 */
export async function ensureRaid(now = new Date()): Promise<Raid> {
  const weekly = await ensureWeeklyRaid(now);
  const event = eventBossForWeek(weekly.weekKey);
  if (weekly.status !== "killed" || !event) return weekly;
  return ensureEventRaid(weekly, event.id, now);
}

/** Create (once) the event raid that follows a dead weekly boss: fixed HP, same deadline. */
async function ensureEventRaid(weekly: Raid, bossId: string, now: Date): Promise<Raid> {
  const key = { weekKey_kind: { weekKey: weekly.weekKey, kind: "event" } };
  const boss = eventBossById(bossId)!;
  const existing = await db.raid.findUnique({ where: key });
  if (existing) return syncEventHp(existing, boss.hp);
  try {
    const raid = await db.raid.create({
      data: { weekKey: weekly.weekKey, kind: "event", bossId: boss.id, maxHp: BigInt(boss.hp), hp: BigInt(boss.hp), refDamage: weekly.refDamage, players: weekly.players, deadline: weekly.deadline > now ? weekly.deadline : startOfDay(addDays(weekly.weekKey, 7)) },
    });
    await db.raidLog.create({ data: { raidId: raid.id, kind: "spawn", text: `🩸 ${boss.intro}` } });
    return raid;
  } catch {
    return db.raid.findUniqueOrThrow({ where: key });
  }
}

/**
 * If the event boss's HP was retuned after it spawned, move the live raid to the new max HP
 * and keep the damage already dealt (it never dies from a retune: at least 1 HP is left).
 */
async function syncEventHp(raid: Raid, maxHp: number): Promise<Raid> {
  if (raid.status !== "active" || raid.maxHp === BigInt(maxHp)) return raid;
  const dealt = raid.maxHp - raid.hp;
  const hp = BigInt(maxHp) - dealt > 0n ? BigInt(maxHp) - dealt : 1n;
  // conditional on the old max HP, so concurrent page loads retune it only once
  await db.raid.updateMany({ where: { id: raid.id, status: "active", maxHp: raid.maxHp }, data: { maxHp: BigInt(maxHp), hp: { decrement: raid.hp - hp } } });
  return db.raid.findUniqueOrThrow({ where: { id: raid.id } });
}

/** Recently active heroes and their expected damage per raid fight against `bossId` (sizes a raid's shared HP). */
async function activeEstimates(bossId: string, now: Date, turnLimit: number = RAID.turnLimit) {
  const since = addDays(dayKeyFor(now), -RAID.activeDays);
  const active = await db.character.findMany({ where: { OR: [{ lastRunDay: { gte: since } }, { battleAttempts: { some: { createdAt: { gte: startOfDay(since) } } } }] } });
  const estimates = active.length ? await Promise.all(active.map((c) => estimateFightDamage(c, bossId, turnLimit))) : [5000];
  const sum = estimates.reduce((a, b) => a + b, 0);
  return { players: Math.max(1, active.length), sum, refDamage: Math.max(1, Math.round(sum / estimates.length)) };
}

/** Today's daily raid, created on the first visit after the daily reset; the boss escapes at the next reset. */
export async function ensureDailyRaid(now = new Date()): Promise<Raid> {
  await closeExpired(now);
  const dayKey = dayKeyFor(now);
  // a daily raid's weekKey column holds its DAY key
  const key = { weekKey_kind: { weekKey: dayKey, kind: "daily" } };
  const existing = await db.raid.findUnique({ where: key });
  if (existing) return existing;
  const boss = dailyBossFor(dayKey);
  const { players, sum, refDamage } = await activeEstimates(boss.id, now, DAILY_RAID.turnLimit);
  const maxHp = Math.max(DAILY_RAID.minHp, Math.round(sum * DAILY_RAID.fightsPerDay * DAILY_RAID.hpShare));
  try {
    const raid = await db.raid.create({ data: { weekKey: dayKey, kind: "daily", bossId: boss.id, maxHp: BigInt(maxHp), hp: BigInt(maxHp), refDamage, players, deadline: startOfDay(addDays(dayKey, 1)) } });
    await db.raidLog.create({ data: { raidId: raid.id, kind: "spawn", text: `${boss.name} appears! ${boss.intro}` } });
    return raid;
  } catch {
    return db.raid.findUniqueOrThrow({ where: key });
  }
}

/** The raid a request is about. */
export const currentRaid = (which: RaidWhich, now = new Date()) => (which === "daily" ? ensureDailyRaid(now) : ensureRaid(now));

/** This week's raid boss, created on first visit after Monday's reset. */
async function ensureWeeklyRaid(now = new Date()): Promise<Raid> {
  await closeExpired(now);
  const weekKey = weekKeyFor(dayKeyFor(now));
  const existing = await db.raid.findUnique({ where: { weekKey_kind: { weekKey, kind: "weekly" } } });
  if (existing) return existing;
  const boss = bossForWeek(weekKey);
  const { players, sum, refDamage } = await activeEstimates(boss.id, now);
  const perDay = sum * (RAID.fightsPerDay + RAID.triviaFightsPerDay);
  const maxHp = Math.max(RAID.minHp, Math.round(perDay * RAID.killDays * RAID.participation));
  try {
    const raid = await db.raid.create({ data: { weekKey, bossId: boss.id, maxHp: BigInt(maxHp), hp: BigInt(maxHp), refDamage, players, deadline: startOfDay(addDays(weekKey, 7)) } });
    await db.raidLog.create({ data: { raidId: raid.id, kind: "spawn", text: `${boss.name} appears! ${boss.intro}` } });
    return raid;
  } catch {
    // someone else created it at the same moment
    return db.raid.findUniqueOrThrow({ where: { weekKey_kind: { weekKey, kind: "weekly" } } });
  }
}

export async function activeBuffs(raidId: string, now: Date) {
  return db.raidBuff.findMany({ where: { raidId, expiresAt: { gt: now } }, orderBy: { expiresAt: "desc" } });
}

/**
 * Subtract damage from the shared HP atomically. Returns what was actually dealt and whether this hit killed
 * the boss. The kill is awarded exactly once (killedAt is set only while it's still null).
 */
/** Give a title once (no-op if the hero already has it). */
export async function grantTitle(tx: Tx, characterId: string, title: string) {
  await tx.$executeRaw`UPDATE "Character" SET titles = array_append(titles, ${title}) WHERE id = ${characterId} AND NOT (${title} = ANY(titles))`;
}

/** Taking part in a raid (any damage or a support cast) earns its boss's raider title. */
async function grantRaiderTitle(tx: Tx, raidId: string, characterId: string) {
  const raid = await tx.raid.findUnique({ where: { id: raidId }, select: { bossId: true } });
  if (raid) await grantTitle(tx, characterId, raiderTitle(raidBossById(raid.bossId)));
}

export async function applyDamage(tx: Tx, raidId: string, c: Pick<Character, "id" | "name">, amount: number, source: "fight" | "trivia"): Promise<{ dealt: number; hp: number; killed: boolean }> {
  if (amount <= 0) return { dealt: 0, hp: -1, killed: false };
  const rows = await tx.$queryRaw<{ old: bigint; hp: bigint; max: bigint }[]>`
    UPDATE "Raid" r SET hp = GREATEST(o.hp - ${BigInt(Math.round(amount))}, 0)
    FROM (SELECT id, hp FROM "Raid" WHERE id = ${raidId} FOR UPDATE) o
    WHERE r.id = o.id AND r.status = 'active' AND r.deadline > now()
    RETURNING o.hp AS old, r.hp AS hp, r."maxHp" AS max`;
  if (!rows.length) return { dealt: 0, hp: -1, killed: false };
  const old = Number(rows[0].old), hp = Number(rows[0].hp), max = Number(rows[0].max);
  const dealt = old - hp;
  await tx.raidContribution.upsert({
    where: { raidId_characterId: { raidId, characterId: c.id } },
    create: { raidId, characterId: c.id, fightDamage: source === "fight" ? BigInt(dealt) : 0n, triviaDamage: source === "trivia" ? BigInt(dealt) : 0n },
    update: source === "fight" ? { fightDamage: { increment: BigInt(dealt) } } : { triviaDamage: { increment: BigInt(dealt) } },
  });
  if (dealt > 0) await grantRaiderTitle(tx, raidId, c.id);
  const before = phaseFor(old, max), after = phaseFor(hp, max);
  if (after > before && hp > 0) await tx.raidLog.create({ data: { raidId, kind: "phase", text: `${RAID_PHASES[after].name}! ${RAID_PHASES[after].modifier}` } });
  let killed = false;
  if (hp === 0 && old > 0) {
    const won = await tx.raid.updateMany({ where: { id: raidId, killedAt: null }, data: { status: "killed", killedAt: new Date(), killerId: c.id } });
    if (won.count === 1) {
      killed = true;
      await awardLoot(tx, raidId, c);
    }
  }
  return { dealt, hp, killed };
}

/** Loot for everyone who helped (≥2% of the damage or ≥3 support casts); MVP gets an extra item. */
async function awardLoot(tx: Tx, raidId: string, killer: Pick<Character, "id" | "name">) {
  const raid = await tx.raid.findUniqueOrThrow({ where: { id: raidId } });
  if (raid.kind === "daily") return awardDailyLoot(tx, raid, killer);
  const event = eventBossById(raid.bossId);
  if (event) return awardEventLoot(tx, raid, event, killer);
  const boss = raidBossById(raid.bossId);
  const contributions = await tx.raidContribution.findMany({ where: { raidId }, include: { character: true } });
  const total = contributions.reduce((a, x) => a + Number(x.fightDamage + x.triviaDamage), 0) || 1;
  const weekday = daysBetween(raid.weekKey, dayKeyFor(new Date()));
  const topDamage = Math.max(0, ...contributions.map((x) => Number(x.fightDamage + x.triviaDamage)));
  const mvp = [...contributions].sort((a, b) => Number(b.fightDamage + b.triviaDamage - (a.fightDamage + a.triviaDamage)))[0];
  await tx.raid.update({ where: { id: raidId }, data: { mvpId: mvp?.characterId ?? null } });
  await tx.raidLog.create({ data: { raidId, kind: "kill", text: `💀 ${killer.name} landed the KILL SHOT on ${boss.name}!` } });
  for (const x of contributions) {
    const share = Number(x.fightDamage + x.triviaDamage) / total;
    if (share < RAID.minDamageShare && x.supportCasts < RAID.minSupportCasts) continue;
    const c = x.character;
    const cls = fromDbClass(c.class);
    const slots = unlockedSlots(c.level);
    const pick = () => slots[randomInt(0, slots.length)] ?? SLOTS[0];
    const tiers: Tier[] = [lootTier(weekday)];
    if (mvp && x.characterId === mvp.characterId) tiers.push(lootTier(weekday));
    for (const tier of tiers) await createDrop(tx, { characterId: c.id, cls, slot: pick(), tier, itemLevel: c.level, source: "raid" });
    // special drop: a Mythic item or the raid boss as a pet — likelier the more damage you did
    const dmg = Number(x.fightDamage + x.triviaDamage);
    if (Math.random() < specialDropChance(dmg, topDamage)) {
      const petId = `raid-${boss.id}`;
      const hasPet = await tx.characterPet.findUnique({ where: { characterId_petId: { characterId: c.id, petId } } });
      if (!hasPet && Math.random() < 0.5) {
        await tx.characterPet.create({ data: { characterId: c.id, petId, source: "raid" } });
        await tx.raidLog.create({ data: { raidId, kind: "rarity", text: `🐾 ${c.name} tamed ${boss.name} as a PET!` } });
      } else {
        const it = await createDrop(tx, { characterId: c.id, cls, slot: pick(), tier: "mythic", itemLevel: c.level, source: "raid" });
        await tx.raidLog.create({ data: { raidId, kind: "rarity", text: `🌟 ${c.name} looted a MYTHIC from ${boss.name}: ${it.name}!` } });
      }
    }
    const titles = new Set(c.titles);
    if (Math.random() < RAID.exclusiveChance) titles.add(boss.exclusive);
    if (c.id === killer.id) titles.add("Kill Shot");
    if (mvp && c.id === mvp.characterId) titles.add("Raid MVP");
    await tx.character.update({ where: { id: c.id }, data: { titles: [...titles] } });
    await tx.raidContribution.update({ where: { raidId_characterId: { raidId, characterId: c.id } }, data: { looted: true } });
  }
  if (mvp) await tx.raidLog.create({ data: { raidId, kind: "mvp", text: `👑 ${mvp.character.name} is this week's MVP!` } });
}

/** Event boss down: EVERYONE who took part (any damage or support cast) gets its pet at Mythic grade. */
async function awardEventLoot(tx: Tx, raid: Raid, boss: NonNullable<ReturnType<typeof eventBossById>>, killer: Pick<Character, "id" | "name">) {
  const contributions = await tx.raidContribution.findMany({ where: { raidId: raid.id }, include: { character: { select: { id: true, name: true } } } });
  const mvp = [...contributions].sort((a, b) => Number(b.fightDamage + b.triviaDamage - (a.fightDamage + a.triviaDamage)))[0];
  await tx.raid.update({ where: { id: raid.id }, data: { mvpId: mvp?.characterId ?? null } });
  await tx.raidLog.create({ data: { raidId: raid.id, kind: "kill", text: `💀 ${killer.name} landed the KILL SHOT on ${boss.name}!` } });
  const pet = boss.rewardPet;
  for (const x of contributions) {
    if (x.fightDamage + x.triviaDamage <= 0n && x.supportCasts <= 0) continue;
    await tx.characterPet.upsert({
      where: { characterId_petId: { characterId: x.characterId, petId: pet.id } },
      create: { characterId: x.characterId, petId: pet.id, source: "raid", grade: "mythic" },
      update: { grade: "mythic" },
    });
    const titles = [boss.exclusive, ...(x.characterId === killer.id ? ["Kill Shot"] : []), ...(mvp && x.characterId === mvp.characterId ? ["Raid MVP"] : [])];
    for (const t of titles) await grantTitle(tx, x.characterId, t);
    await tx.raidContribution.update({ where: { raidId_characterId: { raidId: raid.id, characterId: x.characterId } }, data: { looted: true } });
  }
  await tx.raidLog.create({ data: { raidId: raid.id, kind: "rarity", text: `🐾 ${boss.name} is down! Everyone who fought it gets ${pet.name} as a MYTHIC pet.` } });
  if (mvp) await tx.raidLog.create({ data: { raidId: raid.id, kind: "mvp", text: `👑 ${mvp.character.name} dealt the most damage to ${boss.name}!` } });
}

/**
 * Daily boss down: EVERYONE who took part (any damage or support cast) gets the day's cosmetic piece on a
 * themed day (once — no duplicates), otherwise one Epic item.
 */
async function awardDailyLoot(tx: Tx, raid: Raid, killer: Pick<Character, "id" | "name">) {
  const boss = raidBossById(raid.bossId);
  const theme = dailyThemeFor(raid.weekKey);
  const prize = theme ? LASAUGE_BY_ID[theme.cosmetic] : undefined;
  const contributions = await tx.raidContribution.findMany({ where: { raidId: raid.id }, include: { character: true } });
  const mvp = [...contributions].sort((a, b) => Number(b.fightDamage + b.triviaDamage - (a.fightDamage + a.triviaDamage)))[0];
  await tx.raid.update({ where: { id: raid.id }, data: { mvpId: mvp?.characterId ?? null } });
  await tx.raidLog.create({ data: { raidId: raid.id, kind: "kill", text: `💀 ${killer.name} landed the KILL SHOT on ${boss.name}!` } });
  for (const x of contributions) {
    if (x.fightDamage + x.triviaDamage <= 0n && x.supportCasts <= 0) continue;
    const c = x.character;
    const cls = fromDbClass(c.class);
    if (prize) {
      const owned = await tx.item.findFirst({ where: { characterId: c.id, tier: "lasauge", baseType: prize.id }, select: { id: true } });
      if (!owned) await createDrop(tx, { characterId: c.id, cls, slot: prize.slot, tier: "lasauge", itemLevel: c.level, source: "raid", lasaugeId: prize.id });
    } else {
      const slots = unlockedSlots(c.level);
      await createDrop(tx, { characterId: c.id, cls, slot: slots[randomInt(0, slots.length)] ?? SLOTS[0], tier: DAILY_RAID.lootTier, itemLevel: c.level, source: "raid" });
    }
    for (const t of [...(x.characterId === killer.id ? ["Kill Shot"] : []), ...(mvp && x.characterId === mvp.characterId ? ["Raid MVP"] : [])]) await grantTitle(tx, c.id, t);
    await tx.raidContribution.update({ where: { raidId_characterId: { raidId: raid.id, characterId: c.id } }, data: { looted: true } });
  }
  await tx.raidLog.create({ data: { raidId: raid.id, kind: "rarity", text: prize ? `🎁 ${boss.name} is down! Everyone who fought it gets the ${prize.name}.` : `🎁 ${boss.name} is down! Everyone who fought it gets an Epic item.` } });
  if (mvp) await tx.raidLog.create({ data: { raidId: raid.id, kind: "mvp", text: `👑 ${mvp.character.name} dealt the most damage to ${boss.name}!` } });
}

/** A themed daily raid's set: every piece, the day it drops, and whether this hero has it. */
async function themeView(c: Character, dayKey: string) {
  const theme = dailyThemeFor(dayKey);
  if (!theme) return null;
  const days = DAILY_THEMES.filter((t) => t.set === theme.set);
  const owned = new Set((await db.item.findMany({ where: { characterId: c.id, tier: "lasauge", baseType: { in: days.map((d) => d.cosmetic) } }, select: { baseType: true } })).map((i) => i.baseType));
  return {
    set: theme.set,
    prize: { id: theme.cosmetic, name: LASAUGE_BY_ID[theme.cosmetic]?.name ?? theme.cosmetic, slot: LASAUGE_BY_ID[theme.cosmetic]?.slot ?? "helmet" },
    pieces: days.map((d) => ({ id: d.cosmetic, name: LASAUGE_BY_ID[d.cosmetic]?.name ?? d.cosmetic, slot: LASAUGE_BY_ID[d.cosmetic]?.slot ?? "helmet", dayKey: d.dayKey, boss: d.boss.name, owned: owned.has(d.cosmetic) })),
  };
}

// ───────────── public API ─────────────

/**
 * How many fights a hero has right now. Weekly raid: the daily allowance. Daily raid and event bosses: the daily
 * fights, then a bonus fight every hour (ready 1 hour after your last fight; they don't stack).
 */
async function fightsLeftFor(tx: Pick<typeof db, "raidFight">, raid: Pick<Raid, "id" | "bossId" | "kind">, characterId: string, now: Date) {
  const perDay = fightsPerDayFor(raid.bossId, raid.kind);
  const today = dayKeyFor(now);
  const used = await tx.raidFight.count({ where: { raidId: raid.id, characterId, dayKey: today } });
  if (used < perDay || raid.kind === "weekly") return { left: Math.max(0, perDay - used), perDay, nextAt: null as Date | null, bonus: false };
  const last = await tx.raidFight.findFirst({ where: { raidId: raid.id, characterId, dayKey: today }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
  const nextAt = new Date((last?.createdAt.getTime() ?? 0) + DAILY_RAID.bonusFightMs);
  return { left: nextAt <= now ? 1 : 0, perDay, nextAt, bonus: true };
}

export async function raidState(c: Character, now = new Date(), which: RaidWhich = "weekly") {
  const raid = await currentRaid(which, now);
  const boss = raidBossById(raid.bossId);
  const daily = raid.kind === "daily";
  const event = daily ? undefined : eventBossById(raid.bossId);
  const perDay = fightsPerDayFor(raid.bossId, raid.kind);
  const [buffs, contributions, log, fightsToday, myLastCast, prev, theme] = await Promise.all([
    activeBuffs(raid.id, now),
    db.raidContribution.findMany({ where: { raidId: raid.id }, include: { character: { select: { id: true, name: true, class: true, level: true } } } }),
    db.raidLog.findMany({ where: { raidId: raid.id }, orderBy: { createdAt: "desc" }, take: 40 }),
    fightsLeftFor(db, raid, c.id, now),
    db.raidBuff.findFirst({ where: { raidId: raid.id, casterId: c.id }, orderBy: { createdAt: "desc" } }),
    daily ? null : db.raid.findFirst({ where: { weekKey: { lt: raid.weekKey }, kind: "weekly" }, orderBy: { weekKey: "desc" } }),
    daily ? themeView(c, raid.weekKey) : null,
  ]);
  const hp = Number(raid.hp), maxHp = Number(raid.maxHp);
  const phase = phaseFor(hp, maxHp);
  const meter = contributions
    .map((x) => ({ id: x.character.id, name: x.character.name, cls: fromDbClass(x.character.class), level: x.character.level, fight: Number(x.fightDamage), trivia: Number(x.triviaDamage), support: x.supportCasts, total: Number(x.fightDamage + x.triviaDamage) }))
    .sort((a, b) => b.total - a.total);
  const support = SUPPORT[fromDbClass(c.class)];
  const supportReadyAt = myLastCast ? new Date(myLastCast.createdAt.getTime() + RAID.supportCooldownMs) : null;
  const killer = raid.killerId ? meter.find((m) => m.id === raid.killerId)?.name ?? null : null;
  return {
    id: raid.id,
    kind: (daily ? "daily" : raid.kind === "event" ? "event" : "weekly") as "daily" | "event" | "weekly",
    weekKey: raid.weekKey,
    boss: { id: boss.id, name: boss.name, sprite: boss.sprite, fallbackSprite: boss.fallbackSprite, intro: boss.intro, taunt: boss.taunt, exclusive: boss.exclusive },
    hp,
    maxHp,
    status: raid.status as "active" | "killed" | "escaped",
    deadline: raid.deadline.toISOString(),
    killedAt: raid.killedAt?.toISOString() ?? null,
    killer,
    mvpId: raid.mvpId,
    lastMvpId: prev?.mvpId ?? null,
    phase,
    phases: RAID_PHASES.map((p) => ({ name: p.name, modifier: p.modifier })),
    buffs: buffs.map((b) => ({ kind: b.kind as SupportKind, name: SUPPORT_BY_KIND[b.kind as SupportKind]?.name ?? b.kind, icon: SUPPORT_BY_KIND[b.kind as SupportKind]?.icon ?? "✨", caster: b.casterName, expiresAt: b.expiresAt.toISOString() })),
    meter,
    log: log.map((l) => ({ id: l.id, kind: l.kind, text: l.text, at: l.createdAt.toISOString() })),
    fightsLeft: fightsToday.left,
    fightsPerDay: perDay,
    /** daily raid, all fights used: when the next bonus fight is ready */
    nextFightAt: fightsToday.nextAt?.toISOString() ?? null,
    bonusFights: fightsToday.bonus,
    event: event ? { rewardPet: { name: event.rewardPet.name, sprite: event.rewardPet.sprite } } : null,
    theme,
    xpPerFight: raidFightXp(tierStageOf(c)),
    support: { ...support, readyAt: supportReadyAt && supportReadyAt > now ? supportReadyAt.toISOString() : null },
    celebrate: raid.status === "killed" && c.raidCelebrated !== raid.id,
  };
}

/** The "go raid!" pop-up: both raids at a glance (null when there's nothing to do in it right now). */
export async function raidReminder(c: Character, now = new Date()) {
  const card = async (which: RaidWhich) => {
    const r = await raidState(c, now, which);
    if (r.status !== "active") return null;
    return {
      which,
      kind: r.kind,
      boss: { name: r.boss.name, sprite: r.boss.sprite, fallbackSprite: r.boss.fallbackSprite },
      hp: r.hp,
      maxHp: r.maxHp,
      fightsLeft: r.fightsLeft,
      fightsPerDay: r.fightsPerDay,
      bonusFights: r.bonusFights,
      deadline: r.deadline,
      prize: r.theme ? r.theme.prize : null,
      rewardPet: r.event?.rewardPet ?? null,
    };
  };
  const [daily, weekly] = await Promise.all([card("daily"), card("weekly")]);
  return { dayKey: dayKeyFor(now), daily, weekly };
}

export async function startRaidFight(c: Character, now = new Date(), which: RaidWhich = "weekly") {
  const raid = await currentRaid(which, now);
  if (raid.status !== "active") throw new HttpError(409, raid.status === "killed" ? "The boss is already dead — loot is in your bag!" : which === "daily" ? "The boss escaped today." : "The boss escaped this week.");
  const today = dayKeyFor(now);
  const buffs = [...new Set((await activeBuffs(raid.id, now)).map((b) => b.kind as SupportKind))];
  const setup: RaidSetup = { bossId: raid.bossId, phase: phaseFor(Number(raid.hp), Number(raid.maxHp)), buffs, tierStage: tierStageOf(c), turnLimit: turnLimitFor(raid.kind) };
  const seed = randomInt(1, 2 ** 31 - 1);
  const fight = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`raidfight:${c.id}`}))`;
    // resume an unfinished fight (page reloads / double mounts don't burn attempts or re-roll the seed)
    const pending = await tx.raidFight.findFirst({ where: { raidId: raid.id, characterId: c.id, dayKey: today, status: "pending" }, orderBy: { createdAt: "desc" } });
    if (pending) return pending;
    const { left, perDay, nextAt } = await fightsLeftFor(tx, raid, c.id, now);
    if (left <= 0) {
      if (nextAt) throw new HttpError(400, `Your next bonus fight is ready in ${Math.ceil((nextAt.getTime() - now.getTime()) / 60_000)} min.`);
      throw new HttpError(400, `You've used your ${perDay} raid fights today. Come back after the reset!`);
    }
    return tx.raidFight.create({ data: { raidId: raid.id, characterId: c.id, dayKey: today, seed, setup: { ...setup }, createdAt: now } });
  });
  const used = fight.setup as unknown as RaidSetup;
  const profile = raidProfile(await heroProfile(c), used);
  return { fightId: fight.id, seed: fight.seed, stage: raidStage(used), profile, setup: used };
}

export async function finishRaidFight(c: Character, fightId: string, inputs: InputLog) {
  if (inputs.length > Math.max(RAID.turnLimit, DAILY_RAID.turnLimit) + 5) throw new HttpError(400, "Input log too long.");
  const fight = await db.raidFight.findFirst({ where: { id: fightId, characterId: c.id } });
  if (!fight) throw new HttpError(404, "Raid fight not found.");
  if (fight.status !== "pending") throw new HttpError(409, "That fight is already finished.");
  const setup = fight.setup as unknown as RaidSetup;
  if (inputs.length > maxInputs(setup)) throw new HttpError(400, "Input log too long.");
  const fresh = await db.character.findUniqueOrThrow({ where: { id: c.id } });
  // server-authoritative replay with the server's view of the hero
  const profile = raidProfile(await heroProfile(fresh), setup);
  const damage = Math.max(0, Math.round(FIGHT_HP - lastBossHp(fight.seed, raidStage(setup), profile, inputs)));
  return db.$transaction(async (tx) => {
    const claimed = await tx.raidFight.updateMany({ where: { id: fight.id, status: "pending" }, data: { status: "done", inputLog: inputs, damage: BigInt(damage) } });
    if (claimed.count === 0) throw new HttpError(409, "That fight is already finished.");
    const res = await applyDamage(tx, fight.raidId, fresh, damage, "fight");
    if (res.dealt > 0) await tx.raidLog.create({ data: { raidId: fight.raidId, kind: "fight", text: `⚔ ${fresh.name} hit for ${res.dealt.toLocaleString("en-US")} in a raid fight.` } });
    const xp = res.dealt > 0 ? await giveRaidXp(tx, fresh.id, setup.tierStage) : null;
    const loot = res.killed ? await tx.item.findMany({ where: { characterId: fresh.id, source: "raid" }, orderBy: { createdAt: "desc" }, take: 2 }) : [];
    return { damage, dealt: res.dealt, hp: res.hp, killed: res.killed, xpGained: xp?.gained ?? 0, levelUp: xp?.levelUp ?? null, loot: loot.map((i) => itemView(i, fromDbClass(fresh.class))) };
  });
}

/** XP for a raid fight that hit the boss (see raidFightXp). */
export async function giveRaidXp(tx: Tx, characterId: string, tierStage: number) {
  const c = await tx.character.findUniqueOrThrow({ where: { id: characterId }, select: { level: true, xp: true } });
  const gained = raidFightXp(tierStage);
  const xp = applyXp(c.level, c.xp, gained);
  await tx.character.update({ where: { id: characterId }, data: { level: xp.level, xp: xp.xp } });
  return { gained, levelUp: xp.levelsGained > 0 ? { from: c.level, to: xp.level } : null };
}

export async function castSupport(c: Character, now = new Date(), which: RaidWhich = "weekly") {
  const raid = await currentRaid(which, now);
  if (raid.status !== "active") throw new HttpError(409, which === "daily" ? "Today's raid is over." : "The raid is over for this week.");
  const skill = SUPPORT[fromDbClass(c.class)];
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`raidbuff:${c.id}`}))`;
    const last = await tx.raidBuff.findFirst({ where: { raidId: raid.id, casterId: c.id }, orderBy: { createdAt: "desc" } });
    if (last && last.createdAt.getTime() + RAID.supportCooldownMs > now.getTime()) throw new HttpError(400, `${skill.name} is recharging.`);
    await tx.raidBuff.create({ data: { raidId: raid.id, kind: skill.kind, casterId: c.id, casterName: c.name, expiresAt: new Date(now.getTime() + RAID.supportMs) } });
    await tx.raidContribution.upsert({ where: { raidId_characterId: { raidId: raid.id, characterId: c.id } }, create: { raidId: raid.id, characterId: c.id, supportCasts: 1 }, update: { supportCasts: { increment: 1 } } });
    await grantRaiderTitle(tx, raid.id, c.id);
    await tx.raidLog.create({ data: { raidId: raid.id, kind: "support", text: `${skill.icon} ${c.name} cast ${skill.name}: ${skill.desc}` } });
    return { ok: true };
  });
}

/** Trivia strike: a correct daily answer hits this week's raid boss (if there is a live one). */
export async function triviaStrike(tx: Tx, c: Pick<Character, "id" | "name">, tier: Tier, now = new Date()) {
  // whichever of this week's raids is still alive (the weekly boss, or the event boss after it)
  const raid = await tx.raid.findFirst({ where: { weekKey: weekKeyFor(dayKeyFor(now)), kind: { not: "daily" }, status: "active", deadline: { gt: now } }, orderBy: { createdAt: "desc" } });
  if (!raid) return null;
  const mark = await tx.raidBuff.count({ where: { raidId: raid.id, kind: "mark", expiresAt: { gt: now } } });
  const phase = RAID_PHASES[phaseFor(Number(raid.hp), Number(raid.maxHp))];
  const amount = Math.round(raid.refDamage * TRIVIA_STRIKE[tier] * (mark ? 1.1 : 1) * phase.heroDmg);
  const res = await applyDamage(tx, raid.id, c, amount, "trivia");
  if (res.dealt > 0 && ["epic", "legendary", "mythic", "lasauge"].includes(tier)) {
    const label = tier === "mythic" || tier === "lasauge" ? "MYTHIC Rarity Strike" : `${tier[0].toUpperCase()}${tier.slice(1)} trivia strike`;
    await tx.raidLog.create({ data: { raidId: raid.id, kind: tier === "mythic" || tier === "lasauge" ? "rarity" : "trivia", text: `✨ ${c.name} landed a ${label} for ${res.dealt.toLocaleString("en-US")}!` } });
  }
  return res.dealt > 0 ? { dealt: res.dealt, killed: res.killed } : null;
}

export async function markCelebrated(c: Character, raidId: string) {
  await db.character.update({ where: { id: c.id }, data: { raidCelebrated: raidId } });
}

export async function raidHistory() {
  const raids = await db.raid.findMany({ orderBy: [{ weekKey: "desc" }, { createdAt: "desc" }], take: 30, include: { contributions: { include: { character: { select: { id: true, name: true, class: true } } } } } });
  return raids.map((r) => {
    const boss = raidBossById(r.bossId);
    return {
      weekKey: r.weekKey,
      kind: r.kind,
      boss: boss.name,
      sprite: boss.sprite,
      status: r.status,
      killDay: r.killedAt ? daysBetween(weekKeyFor(r.weekKey), dayKeyFor(r.killedAt)) : null,
      mvp: r.contributions.find((x) => x.characterId === r.mvpId)?.character.name ?? null,
      killer: r.contributions.find((x) => x.characterId === r.killerId)?.character.name ?? null,
      players: r.contributions
        .map((x) => ({ name: x.character.name, cls: fromDbClass(x.character.class), damage: Number(x.fightDamage + x.triviaDamage), support: x.supportCasts }))
        .sort((a, b) => b.damage - a.damage),
    };
  });
}
