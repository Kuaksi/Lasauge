import "server-only";
import { fromDbClass } from "@/lib/character/classes";
import { parseAppearance } from "@/lib/character/appearance";
import type { Tier } from "@/lib/game/config";
import { LASAUGE_BY_ID } from "@/lib/gear/uniques";
import { PET_BY_ID } from "@/lib/game/pets";
import { EVENT_BOSSES, RAID, STRIKE_DAMAGE, queuedBoss, raidBossById, raidHpFor, type RaidReward } from "@/lib/raid/config";
import { addDays, dayKeyFor } from "@/lib/time/day";
import type { Character, Raid } from "@/generated/prisma/client";
import { db } from "./db";
import { grantCosmetic, grantPet } from "./cosmetics";

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

/** Raids of the simple game: kind "main", weekKey "main-<n>" (the n-th boss), no deadline. */
const KIND = "main";
const keyOf = (n: number) => `main-${n}`;
const numberOf = (r: Pick<Raid, "weekKey">) => Number(r.weekKey.slice(5)) || 1;
const NO_DEADLINE = new Date("2100-01-01T00:00:00Z");

/** Give a title once (no-op if the hero already has it). */
export async function grantTitle(tx: Tx, characterId: string, title: string) {
  await tx.$executeRaw`UPDATE "Character" SET titles = array_append(titles, ${title}) WHERE id = ${characterId} AND NOT (${title} = ANY(titles))`;
}

async function activePlayers(now: Date) {
  const since = addDays(dayKeyFor(now), -RAID.activeDays);
  return db.character.count({ where: { lastRunDay: { gte: since } } });
}

/** Create the n-th boss (once — concurrent callers get the same row). */
async function spawn(n: number, now: Date): Promise<Raid> {
  const where = { weekKey_kind: { weekKey: keyOf(n), kind: KIND } };
  const existing = await db.raid.findUnique({ where });
  if (existing) return existing;
  const { boss } = queuedBoss(n);
  const players = await activePlayers(now);
  const maxHp = raidHpFor(players);
  let hp = maxHp;
  // the first boss takes over the Carnage fight that was going on when the raid changed: same share of HP left
  const carried = n === 1 ? await db.raid.findFirst({ where: { kind: "event", bossId: EVENT_BOSSES[0].id, status: "active" }, include: { contributions: true } }) : null;
  if (carried && carried.maxHp > 0n) hp = Math.max(1, Math.round((maxHp * Number(carried.hp)) / Number(carried.maxHp)));
  try {
    return await db.$transaction(async (tx) => {
      const raid = await tx.raid.create({ data: { weekKey: keyOf(n), kind: KIND, bossId: boss.id, maxHp: BigInt(maxHp), hp: BigInt(hp), refDamage: 0, players, deadline: NO_DEADLINE, createdAt: now } });
      if (n === 1) {
        // the old raids (weekly, daily, event) are over
        await tx.raid.updateMany({ where: { kind: { not: KIND }, status: "active" }, data: { status: "retired" } });
        // everyone who already fought Carnage still counts as having hit it
        for (const x of carried?.contributions ?? []) {
          const dmg = x.fightDamage + x.triviaDamage;
          if (dmg > 0n) await tx.raidContribution.create({ data: { raidId: raid.id, characterId: x.characterId, triviaDamage: dmg } });
        }
      }
      await tx.raidLog.create({ data: { raidId: raid.id, kind: "spawn", text: `⚔ ${boss.intro}` } });
      return raid;
    });
  } catch {
    return db.raid.findUniqueOrThrow({ where });
  }
}

/** The boss everyone is fighting now: the newest one, or the next one once it's dead. */
export async function ensureRaid(now = new Date()): Promise<Raid> {
  const latest = await db.raid.findFirst({ where: { kind: KIND }, orderBy: { createdAt: "desc" } });
  if (!latest) return spawn(1, now);
  if (latest.status === "active") return latest;
  return spawn(numberOf(latest) + 1, now);
}

/** What a reward looks like on screen. */
export function rewardView(r: RaidReward) {
  if (r.kind === "pet") {
    const p = PET_BY_ID[r.id];
    return { kind: "pet" as const, id: r.id, name: p?.name ?? r.id, sprite: p?.sprite ?? null, slot: null };
  }
  const u = LASAUGE_BY_ID[r.id];
  return { kind: "cosmetic" as const, id: r.id, name: u?.name ?? r.id, sprite: null, slot: u?.slot ?? null };
}

/** Boss down: EVERYONE who hit it gets its reward (pets at Mythic grade), its title, and a letter about it. */
async function awardKill(tx: Tx, raid: Raid, killer: Pick<Character, "id" | "name">) {
  const { boss, reward } = queuedBoss(numberOf(raid));
  const prize = rewardView(reward);
  const contributions = await tx.raidContribution.findMany({ where: { raidId: raid.id }, include: { character: { select: { id: true, name: true, party: true } } } });
  const hitters = contributions.filter((x) => x.fightDamage + x.triviaDamage > 0n);
  const mvp = [...hitters].sort((a, b) => Number(b.fightDamage + b.triviaDamage - (a.fightDamage + a.triviaDamage)))[0];
  await tx.raid.update({ where: { id: raid.id }, data: { mvpId: mvp?.characterId ?? null } });
  await tx.raidLog.create({ data: { raidId: raid.id, kind: "kill", text: `💀 ${killer.name} landed the KILL SHOT on ${boss.name}!` } });
  for (const x of hitters) {
    if (reward.kind === "pet") await grantPet(tx, x.character, reward.id, "mythic", "raid");
    else await grantCosmetic(tx, x.characterId, reward.id, "raid");
    for (const t of [boss.exclusive, ...(x.characterId === killer.id ? ["Kill Shot"] : []), ...(mvp && x.characterId === mvp.characterId ? ["Raid MVP"] : [])]) await grantTitle(tx, x.characterId, t);
    await tx.raidContribution.update({ where: { raidId_characterId: { raidId: raid.id, characterId: x.characterId } }, data: { looted: true } });
    await tx.mail.createMany({
      data: [{
        characterId: x.characterId,
        key: `raid-kill-${raid.id}`,
        from: "Lasauge",
        subject: `💀 ${boss.name} is down!`,
        body: `${killer.name} landed the kill shot on ${boss.name}. You hit it for ${Number(x.fightDamage + x.triviaDamage).toLocaleString("en-US")} damage, so you get ${prize.kind === "pet" ? `${prize.name} as a Mythic pet` : `the ${prize.name}`}. It's already in your Wardrobe.\n\nThe next boss is already here. Answer today's quest to hit it!\n\n— Lasauge`,
      }],
      skipDuplicates: true,
    });
  }
  await tx.raidLog.create({ data: { raidId: raid.id, kind: "rarity", text: `🎁 Everyone who hit ${boss.name} gets ${prize.kind === "pet" ? `${prize.name} as a pet` : `the ${prize.name}`}!` } });
  if (mvp) await tx.raidLog.create({ data: { raidId: raid.id, kind: "mvp", text: `👑 ${mvp.character.name} dealt the most damage to ${boss.name}!` } });
}

export interface Strike {
  dealt: number;
  killed: boolean;
  hp: number;
  maxHp: number;
  bossId: string;
  bossName: string;
  sprite: string;
}

/**
 * A correct quest answer strikes the raid boss for its rarity's damage. The kill is awarded exactly once
 * (killedAt is set only while it's still null); the next boss spawns on the next visit.
 */
export async function strikeRaid(tx: Tx, c: Pick<Character, "id" | "name">, tier: Tier, now = new Date()): Promise<Strike | null> {
  const raid = await tx.raid.findFirst({ where: { kind: KIND, status: "active" }, orderBy: { createdAt: "desc" } });
  if (!raid) return null;
  const amount = STRIKE_DAMAGE[tier];
  const rows = await tx.$queryRaw<{ old: bigint; hp: bigint; max: bigint }[]>`
    UPDATE "Raid" r SET hp = GREATEST(o.hp - ${BigInt(amount)}, 0)
    FROM (SELECT id, hp FROM "Raid" WHERE id = ${raid.id} FOR UPDATE) o
    WHERE r.id = o.id AND r.status = 'active'
    RETURNING o.hp AS old, r.hp AS hp, r."maxHp" AS max`;
  if (!rows.length) return null;
  const old = Number(rows[0].old), hp = Number(rows[0].hp), max = Number(rows[0].max);
  const dealt = old - hp;
  const boss = raidBossById(raid.bossId);
  if (dealt <= 0) return null;
  await tx.raidContribution.upsert({
    where: { raidId_characterId: { raidId: raid.id, characterId: c.id } },
    create: { raidId: raid.id, characterId: c.id, triviaDamage: BigInt(dealt) },
    update: { triviaDamage: { increment: BigInt(dealt) } },
  });
  if (["legendary", "mythic", "lasauge"].includes(tier)) await tx.raidLog.create({ data: { raidId: raid.id, kind: "rarity", text: `✨ ${c.name} landed a ${tier === "legendary" ? "Legendary" : "MYTHIC"} strike for ${dealt.toLocaleString("en-US")}!` } });
  let killed = false;
  if (hp === 0 && old > 0) {
    const won = await tx.raid.updateMany({ where: { id: raid.id, killedAt: null }, data: { status: "killed", killedAt: now, killerId: c.id } });
    if (won.count === 1) {
      killed = true;
      await awardKill(tx, { ...raid, status: "killed", hp: 0n }, c);
    }
  }
  return { dealt, killed, hp, maxHp: max, bossId: boss.id, bossName: boss.name, sprite: boss.sprite };
}

/** The raid page. */
export async function raidState(c: Character, now = new Date()) {
  const raid = await ensureRaid(now);
  const n = numberOf(raid);
  const { boss, reward } = queuedBoss(n);
  const next = queuedBoss(n + 1);
  const [contributions, log, lastKill] = await Promise.all([
    db.raidContribution.findMany({ where: { raidId: raid.id }, include: { character: { select: { id: true, name: true, class: true, appearance: true } } } }),
    db.raidLog.findMany({ where: { raidId: raid.id }, orderBy: { createdAt: "desc" }, take: 20 }),
    // the last boss this hero helped kill, for the victory screen (once)
    db.raid.findFirst({ where: { kind: KIND, status: "killed", contributions: { some: { characterId: c.id } } }, orderBy: { killedAt: "desc" } }),
  ]);
  const board = contributions
    .map((x) => ({ id: x.characterId, name: x.character.name, cls: fromDbClass(x.character.class), appearance: parseAppearance(x.character.appearance), damage: Number(x.fightDamage + x.triviaDamage) }))
    .filter((x) => x.damage > 0)
    .sort((a, b) => b.damage - a.damage);
  const mine = board.find((x) => x.id === c.id);
  let celebrate = null;
  if (lastKill && lastKill.id !== c.raidCelebrated) {
    const k = queuedBoss(numberOf(lastKill));
    celebrate = { raidId: lastKill.id, boss: k.boss.name, sprite: k.boss.sprite, reward: rewardView(k.reward) };
  }
  return {
    id: raid.id,
    number: n,
    boss: { id: boss.id, name: boss.name, sprite: boss.sprite, intro: boss.intro },
    hp: Number(raid.hp),
    maxHp: Number(raid.maxHp),
    reward: rewardView(reward),
    next: { name: next.boss.name, sprite: next.boss.sprite, reward: rewardView(next.reward) },
    damage: STRIKE_DAMAGE,
    me: { damage: mine?.damage ?? 0, rank: mine ? board.indexOf(mine) + 1 : null },
    board: board.slice(0, 20).map(({ id, ...x }) => ({ ...x, me: id === c.id })),
    hitters: board.length,
    log: log.map((l) => ({ kind: l.kind, text: l.text, at: l.createdAt.toISOString() })),
    celebrate,
  };
}
export type RaidState = Awaited<ReturnType<typeof raidState>>;

export async function markCelebrated(c: Character, raidId: string) {
  await db.character.update({ where: { id: c.id }, data: { raidCelebrated: raidId } });
}

/** Every boss the group has killed, newest first. */
export async function raidHistory() {
  const raids = await db.raid.findMany({ where: { kind: KIND, status: "killed" }, orderBy: { killedAt: "desc" }, take: 30, include: { contributions: { include: { character: { select: { id: true, name: true, class: true } } } } } });
  return raids.map((r) => {
    const { boss, reward } = queuedBoss(numberOf(r));
    return {
      number: numberOf(r),
      boss: boss.name,
      sprite: boss.sprite,
      reward: rewardView(reward),
      days: r.killedAt ? Math.max(1, Math.ceil((r.killedAt.getTime() - r.createdAt.getTime()) / 86_400_000)) : null,
      killedAt: r.killedAt?.toISOString() ?? null,
      mvp: r.contributions.find((x) => x.characterId === r.mvpId)?.character.name ?? null,
      killer: r.contributions.find((x) => x.characterId === r.killerId)?.character.name ?? null,
      players: r.contributions
        .map((x) => ({ name: x.character.name, cls: fromDbClass(x.character.class), damage: Number(x.fightDamage + x.triviaDamage) }))
        .filter((x) => x.damage > 0)
        .sort((a, b) => b.damage - a.damage),
    };
  });
}

/** A light summary for the town / quest screens: the boss and its HP. */
export async function raidBrief(now = new Date()) {
  const raid = await ensureRaid(now);
  const { boss, reward } = queuedBoss(numberOf(raid));
  return { boss: { id: boss.id, name: boss.name, sprite: boss.sprite }, hp: Number(raid.hp), maxHp: Number(raid.maxHp), reward: rewardView(reward) };
}
export type RaidBrief = Awaited<ReturnType<typeof raidBrief>>;
