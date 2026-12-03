/**
 * Weekly raid: shared HP, exactly-once kill, loot, fights and support skills (needs Postgres; TEST_DATABASE_URL).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://lasauge:lasauge@localhost:5432/lasauge_test";

const { db } = await import("@/lib/server/db");
const raidMod = await import("@/lib/server/raid");
const { autoPlay } = await import("@/lib/combat/engine");
const { dayKeyFor } = await import("@/lib/time/day");
const { DAILY_RAID, DAILY_THEMES, EVENT_BOSSES, fightsPerDayFor, raidFightXp } = await import("@/lib/raid/config");
const { createDrop } = await import("@/lib/server/drops");
const { sendQuestGift } = await import("@/lib/server/raid-gifts");
const { claimMail } = await import("@/lib/server/mail");
const { raidStage } = await import("@/lib/raid/fight");
const { stageSpec } = await import("@/lib/combat/stages");

const tag = `rd${Date.now()}`;
const week = raidMod.weekKeyFor(dayKeyFor());

async function makeCharacter(n: number, cls: "WIZARD" | "WARRIOR" = "WIZARD") {
  const user = await db.user.create({ data: { id: `${tag}-u${n}`, name: "t", email: `${tag}-${n}@x.test`, emailVerified: true } });
  return db.character.create({ data: { userId: user.id, name: `${tag}${n}`, nameKey: `${tag}${n}`.toLowerCase(), class: cls, appearance: {}, level: 5, lastRunDay: dayKeyFor() } });
}

async function freshRaid(hp: number, refDamage = 1000) {
  await db.raid.deleteMany({ where: { weekKey: week } });
  return db.raid.create({ data: { weekKey: week, bossId: "mimic", maxHp: BigInt(hp), hp: BigInt(hp), refDamage, players: 3, deadline: new Date(Date.now() + 3 * 86_400_000) } });
}

beforeAll(async () => {
  await db.raid.deleteMany({ where: { weekKey: week } });
});
afterAll(async () => {
  await db.raid.deleteMany({ where: { weekKey: week } });
  await db.user.deleteMany({ where: { id: { startsWith: tag } } });
  await db.$disconnect();
});

describe("weekly raid", () => {
  it("creates one raid per week with HP scaled to active players", async () => {
    await makeCharacter(0);
    const a = await raidMod.ensureRaid();
    const b = await raidMod.ensureRaid();
    expect(a.id).toBe(b.id);
    expect(a.weekKey).toBe(week);
    expect(Number(a.maxHp)).toBeGreaterThan(0);
  });

  it("awards the kill exactly once when two strikes land at the same moment, and loots helpers", async () => {
    const raid = await freshRaid(1500, 2000);
    const [x, y] = await Promise.all([makeCharacter(1), makeCharacter(2, "WARRIOR")]);
    // two mythic trivia strikes at once, each big enough to kill
    const results = await Promise.all([x, y].map((c) => db.$transaction((tx) => raidMod.triviaStrike(tx, c, "mythic"))));
    expect(results.filter((r) => r?.killed)).toHaveLength(1);
    const after = await db.raid.findUniqueOrThrow({ where: { id: raid.id } });
    expect(after.status).toBe("killed");
    expect(Number(after.hp)).toBe(0);
    const killer = await db.character.findUniqueOrThrow({ where: { id: after.killerId! } });
    expect(killer.titles).toContain("Kill Shot");
    const loot = await db.item.findMany({ where: { characterId: killer.id, source: "raid" } });
    expect(loot.length).toBeGreaterThanOrEqual(1);
    // the shared HP never goes below zero and total damage equals max HP
    const sum = (await db.raidContribution.findMany({ where: { raidId: raid.id } })).reduce((a, c) => a + Number(c.fightDamage + c.triviaDamage), 0);
    expect(sum).toBe(1500);
  });

  it("raid fights are server-replayed, count toward the shared HP, and are limited to 3 per day", async () => {
    await freshRaid(10_000_000);
    const c = await makeCharacter(3);
    let total = 0;
    for (let i = 0; i < 3; i++) {
      const start = await raidMod.startRaidFight(c);
      const run = autoPlay(start.seed, start.stage, start.profile);
      const fin = await raidMod.finishRaidFight(c, start.fightId, run.inputs);
      expect(fin.damage).toBeGreaterThan(0);
      total += fin.dealt;
      await expect(raidMod.finishRaidFight(c, start.fightId, run.inputs)).rejects.toThrow(/already finished/);
    }
    await expect(raidMod.startRaidFight(c)).rejects.toThrow(/3 raid fights/);
    const raid = await db.raid.findUniqueOrThrow({ where: { weekKey_kind: { weekKey: week, kind: "weekly" } } });
    expect(Number(raid.hp)).toBe(10_000_000 - total);
  });

  it("support skills last 2 hours for everyone and have a cooldown", async () => {
    await freshRaid(10_000_000);
    const w = await makeCharacter(4, "WARRIOR");
    await raidMod.castSupport(w);
    await expect(raidMod.castSupport(w)).rejects.toThrow(/recharging/);
    const other = await makeCharacter(5);
    const state = await raidMod.raidState(other);
    expect(state.buffs.map((b) => b.kind)).toContain("banner");
    const start = await raidMod.startRaidFight(other);
    expect(start.setup.buffs).toContain("banner");
  });

  it("everyone who takes part earns the boss's raider title", async () => {
    const raid = await freshRaid(10_000_000);
    const { RAID_BOSSES, raiderTitle } = await import("@/lib/raid/config");
    const title = raiderTitle(RAID_BOSSES.find((b) => b.id === raid.bossId)!);
    const helper = await makeCharacter(6, "WARRIOR");
    await raidMod.castSupport(helper);
    const striker = await makeCharacter(7);
    await db.$transaction((tx) => raidMod.applyDamage(tx, raid.id, striker, 1000, "fight"));
    const bystander = await makeCharacter(8);
    for (const [c, has] of [[helper, true], [striker, true], [bystander, false]] as const) {
      const fresh = await db.character.findUniqueOrThrow({ where: { id: c.id } });
      expect(fresh.titles.includes(title), fresh.name).toBe(has);
    }
    // only once, however much they play
    await db.$transaction((tx) => raidMod.applyDamage(tx, raid.id, striker, 1000, "fight"));
    expect((await db.character.findUniqueOrThrow({ where: { id: striker.id } })).titles.filter((t) => t === title)).toHaveLength(1);
  });

  it("Carnage event: appears once the week's boss is dead, 1,000,000 HP, 5 fights a day, Venom for every raider", async () => {
    const ev = EVENT_BOSSES.find((b) => b.id === "carnage")!;
    const at = new Date(`${ev.weekKey}T17:00:00Z`); // a day inside the event week
    at.setUTCDate(at.getUTCDate() + 2);
    await db.raid.deleteMany({ where: { weekKey: ev.weekKey } });
    await db.raid.create({ data: { weekKey: ev.weekKey, bossId: "lagspike", maxHp: 1000n, hp: 0n, refDamage: 500, players: 3, status: "killed", killedAt: at, deadline: new Date(Date.now() + 3 * 86_400_000) } });
    const raid = await raidMod.ensureRaid(at);
    expect(raid.kind).toBe("event");
    expect(raid.bossId).toBe("carnage");
    expect(Number(raid.maxHp)).toBe(1_000_000);
    expect((await raidMod.ensureRaid(at)).id).toBe(raid.id);

    // a Carnage that spawned at the old 2M HP is retuned to 1M, keeping the damage already dealt
    await db.raid.update({ where: { id: raid.id }, data: { maxHp: 2_000_000n, hp: 1_700_000n } });
    const retuned = await raidMod.ensureRaid(at);
    expect(Number(retuned.maxHp)).toBe(1_000_000);
    expect(Number(retuned.hp)).toBe(700_000);
    expect(Number((await raidMod.ensureRaid(at)).hp)).toBe(700_000);

    // as weak as the stage-1 Green Slime, whatever the hero's level
    const stage = raidStage({ bossId: "carnage", phase: 0, buffs: [], tierStage: 40 });
    expect(stage.enemies[0].attack).toBeLessThanOrEqual(Math.round(stageSpec(1).enemies[0].attack * 1.1) + 1);

    const a = await makeCharacter(20), b = await makeCharacter(21), idle = await makeCharacter(22);
    expect(fightsPerDayFor("carnage")).toBe(5);
    // after the 5 fights: a bonus fight every hour, like the daily raid
    await db.raid.update({ where: { id: raid.id }, data: { deadline: new Date(Date.now() + 3 * 86_400_000) } });
    for (let i = 0; i < 5; i++) {
      const f = await raidMod.startRaidFight(a, at);
      await raidMod.finishRaidFight(a, f.fightId, autoPlay(f.seed, f.stage, f.profile).inputs);
    }
    const tired = await raidMod.raidState(a, at);
    expect(tired.bonusFights).toBe(true);
    expect(tired.fightsLeft).toBe(0);
    await expect(raidMod.startRaidFight(a, at)).rejects.toThrow(/bonus fight is ready in/);
    expect((await raidMod.raidState(a, new Date(Date.parse(tired.nextFightAt!) + 1000))).fightsLeft).toBe(1);
    await db.raid.update({ where: { id: raid.id }, data: { hp: raid.maxHp } });
    await db.raidContribution.deleteMany({ where: { raidId: raid.id } });
    await db.raid.update({ where: { id: raid.id }, data: { hp: 1500n } });
    await db.$transaction((tx) => raidMod.applyDamage(tx, raid.id, a, 600, "fight"));
    const kill = await db.$transaction((tx) => raidMod.applyDamage(tx, raid.id, b, 5000, "trivia"));
    expect(kill.killed).toBe(true);
    const pets = await db.characterPet.findMany({ where: { petId: ev.rewardPet.id, characterId: { in: [a.id, b.id, idle.id] } } });
    expect(pets.map((p) => p.characterId).sort()).toEqual([a.id, b.id].sort());
    expect(pets.every((p) => p.grade === "mythic")).toBe(true);
    await db.raid.deleteMany({ where: { weekKey: ev.weekKey } });
  });

  it("daily raid: its own boss and HP each day; on Gundam days every raider gets that day's piece once", async () => {
    const day = DAILY_THEMES[0];
    expect(day.cosmetic).toBe("gundam-helmet");
    const at = new Date(`${day.dayKey}T17:00:00Z`);
    await db.raid.deleteMany({ where: { weekKey: day.dayKey, kind: "daily" } });
    const raid = await raidMod.ensureDailyRaid(at);
    expect(raid.kind).toBe("daily");
    expect(raid.bossId).toBe(day.boss.id);
    expect(raid.deadline.getTime() - at.getTime()).toBeLessThanOrEqual(86_400_000);
    expect((await raidMod.ensureDailyRaid(at)).id).toBe(raid.id);
    expect(fightsPerDayFor(raid.bossId, "daily")).toBe(DAILY_RAID.fightsPerDay);

    const a = await makeCharacter(30), b = await makeCharacter(31), idle = await makeCharacter(32);
    // daily raid fights last 25 turns (the weekly raid's 15)
    await db.raid.update({ where: { id: raid.id }, data: { deadline: new Date(Date.now() + 86_400_000) } });
    const start = await raidMod.startRaidFight(a, at, "daily");
    expect(start.stage.turnLimit).toBe(25);
    const fin = await raidMod.finishRaidFight(a, start.fightId, autoPlay(start.seed, start.stage, start.profile).inputs);
    expect(fin.damage).toBeGreaterThan(0);
    // after the 3 daily fights: one bonus fight an hour (they don't stack)
    for (let i = 0; i < 2; i++) {
      const f = await raidMod.startRaidFight(a, at, "daily");
      await raidMod.finishRaidFight(a, f.fightId, autoPlay(f.seed, f.stage, f.profile).inputs);
    }
    const out = await raidMod.raidState(a, at, "daily");
    expect(out.fightsLeft).toBe(0);
    expect(out.bonusFights).toBe(true);
    await expect(raidMod.startRaidFight(a, at, "daily")).rejects.toThrow(/bonus fight is ready in/);
    const later = new Date(Date.parse(out.nextFightAt!) + 1000);
    expect((await raidMod.raidState(a, later, "daily")).fightsLeft).toBe(1);
    const bonus = await raidMod.startRaidFight(a, later, "daily");
    await raidMod.finishRaidFight(a, bonus.fightId, autoPlay(bonus.seed, bonus.stage, bonus.profile).inputs);
    expect((await raidMod.raidState(a, new Date(later.getTime() + 3 * 3_600_000), "daily")).fightsLeft).toBe(1); // hours away ≠ a pile of fights
    await db.raid.update({ where: { id: raid.id }, data: { hp: raid.maxHp } });
    await db.raidContribution.deleteMany({ where: { raidId: raid.id } });
    const state = await raidMod.raidState(a, at, "daily");
    expect(state.kind).toBe("daily");
    expect(state.theme?.prize.id).toBe("gundam-helmet");
    expect(state.theme?.pieces).toHaveLength(7);

    // b already has the helmet: no duplicate
    await db.$transaction((tx) => createDrop(tx, { characterId: b.id, cls: "wizard", slot: "helmet", tier: "lasauge", itemLevel: 5, source: "raid", lasaugeId: "gundam-helmet" }));
    await db.raid.update({ where: { id: raid.id }, data: { hp: 1500n, deadline: new Date(Date.now() + 86_400_000) } });
    await db.$transaction((tx) => raidMod.applyDamage(tx, raid.id, a, 600, "fight"));
    const kill = await db.$transaction((tx) => raidMod.applyDamage(tx, raid.id, b, 5000, "fight"));
    expect(kill.killed).toBe(true);
    const helmets = await db.item.findMany({ where: { baseType: "gundam-helmet", characterId: { in: [a.id, b.id, idle.id] } } });
    expect(helmets.map((i) => i.characterId).sort()).toEqual([a.id, b.id].sort());
    expect((await raidMod.raidState(a, at, "daily")).theme?.pieces.find((p) => p.id === "gundam-helmet")?.owned).toBe(true);
    await db.raid.deleteMany({ where: { weekKey: day.dayKey, kind: "daily" } });
  });

  it("raid fights give XP", async () => {
    const c = await makeCharacter(40);
    const res = await db.$transaction((tx) => raidMod.giveRaidXp(tx, c.id, 10));
    expect(res.gained).toBe(raidFightXp(10));
    expect(res.gained).toBeGreaterThan(0);
    expect((await db.character.findUniqueOrThrow({ where: { id: c.id } })).xp).toBe(res.gained);
  });

  it("make-good: everyone who played the Dec 3 quest gets the Gundam Helmet by mail, once", async () => {
    const c = await makeCharacter(50), owner = await makeCharacter(51), lazy = await makeCharacter(52);
    await sendQuestGift(c.id, "2026-12-03", true);
    await sendQuestGift(c.id, "2026-12-03", true);
    await sendQuestGift(lazy.id, "2026-12-03", false); // didn't finish the quest
    await sendQuestGift(c.id, "2026-12-04", true); // no gift that day
    await db.$transaction((tx) => createDrop(tx, { characterId: owner.id, cls: "wizard", slot: "helmet", tier: "lasauge", itemLevel: 5, source: "raid", lasaugeId: "gundam-helmet" }));
    await sendQuestGift(owner.id, "2026-12-03", true); // already has it
    const mails = await db.mail.findMany({ where: { characterId: { in: [c.id, owner.id, lazy.id] }, key: { startsWith: "raid-quest-gift-" } } });
    expect(mails.map((m) => m.characterId)).toEqual([c.id]);
    await claimMail(c, mails[0].id);
    expect(await db.item.count({ where: { characterId: c.id, baseType: "gundam-helmet" } })).toBe(1);
  });
});
