/**
 * The raid of the simple game: one boss until it dies, hit only by quest answers (flat damage per rarity),
 * exactly-once kill, a reward for everyone who hit it, then the next boss. Also the per-hero conversion.
 * Needs Postgres (TEST_DATABASE_URL).
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://lasauge:lasauge@localhost:5432/lasauge_test";

const { db } = await import("@/lib/server/db");
const raidMod = await import("@/lib/server/raid");
const { ensureSimple, SIMPLE_VERSION, grantDailyReward, wearCosmetic, wearSet, wardrobe, takeOffOtherClassGear } = await import("@/lib/server/cosmetics");
const { dayKeyFor } = await import("@/lib/time/day");
const { STRIKE_DAMAGE, EVENT_BOSSES, GUNDAM_BOSSES, RAID_BOSSES, RAID_QUEUE_HEAD_LENGTH, queuedBoss } = await import("@/lib/raid/config");
const { MYTHIC_COSMETICS, STARTER_COSMETICS, SHOP_COSMETICS, GIFT_SETS } = await import("@/lib/gear/uniques");
const { equippedTiers } = await import("@/lib/server/character");

const tag = `rd${Date.now()}`;

async function makeCharacter(n: number) {
  const user = await db.user.create({ data: { id: `${tag}-u${n}`, name: "t", email: `${tag}-${n}@x.test`, emailVerified: true } });
  return db.character.create({ data: { userId: user.id, name: `${tag}${n}`, nameKey: `${tag}${n}`.toLowerCase(), class: "WIZARD", appearance: {}, lastRunDay: dayKeyFor(), simpleVersion: SIMPLE_VERSION } });
}
const strike = (c: { id: string; name: string }, tier: Parameters<typeof raidMod.strikeRaid>[2]) => db.$transaction((tx) => raidMod.strikeRaid(tx, c, tier));

beforeEach(async () => {
  await db.raid.deleteMany({});
});
afterAll(async () => {
  await db.raid.deleteMany({});
  await db.user.deleteMany({ where: { id: { startsWith: tag } } });
  await db.$disconnect();
});

describe("the raid boss queue", () => {
  it("Carnage first, then the rest of the Gundam set, then the classic bosses round and round", () => {
    expect(queuedBoss(1).boss.id).toBe("carnage");
    expect(queuedBoss(1).reward).toEqual({ kind: "pet", id: EVENT_BOSSES[0].rewardPet.id });
    expect(queuedBoss(2)).toMatchObject({ boss: { id: "char-zaku" }, reward: { kind: "cosmetic", id: "gundam-chest" } });
    expect(queuedBoss(RAID_QUEUE_HEAD_LENGTH).reward).toEqual({ kind: "cosmetic", id: GUNDAM_BOSSES.at(-1)!.cosmetic });
    const loop = RAID_BOSSES.map((_, i) => queuedBoss(RAID_QUEUE_HEAD_LENGTH + 1 + i).boss.id);
    expect(loop).toEqual(RAID_BOSSES.map((b) => b.id));
    expect(queuedBoss(RAID_QUEUE_HEAD_LENGTH + 1 + RAID_BOSSES.length).boss.id).toBe(RAID_BOSSES[0].id);
  });
  it("damage is flat per rarity: rarer hits harder", () => {
    expect(STRIKE_DAMAGE.common).toBe(100);
    expect(STRIKE_DAMAGE.mythic).toBe(1000);
    expect(STRIKE_DAMAGE.rare).toBeGreaterThan(STRIKE_DAMAGE.uncommon);
  });
});

describe("one boss until it dies", () => {
  it("takes over a live Carnage event raid: same share of HP left, its fighters still count, the old raids retire", async () => {
    const [a] = await Promise.all([makeCharacter(1)]);
    const old = await db.raid.create({ data: { weekKey: "2026-11-30", kind: "event", bossId: "carnage", maxHp: 1_000_000n, hp: 250_000n, refDamage: 1, players: 3, deadline: new Date(Date.now() + 86_400_000) } });
    const weekly = await db.raid.create({ data: { weekKey: "2026-11-30", kind: "weekly", bossId: "mimic", maxHp: 10n, hp: 10n, refDamage: 1, players: 3, deadline: new Date(Date.now() + 86_400_000) } });
    await db.raidContribution.create({ data: { raidId: old.id, characterId: a.id, fightDamage: 5000n } });
    const [r1, r2] = await Promise.all([raidMod.ensureRaid(), raidMod.ensureRaid()]);
    expect(r1.id).toBe(r2.id);
    expect(r1).toMatchObject({ kind: "main", weekKey: "main-1", bossId: "carnage", status: "active" });
    expect(Number(r1.hp) / Number(r1.maxHp)).toBeCloseTo(0.25, 2);
    expect((await db.raid.findUniqueOrThrow({ where: { id: old.id } })).status).toBe("retired");
    expect((await db.raid.findUniqueOrThrow({ where: { id: weekly.id } })).status).toBe("retired");
    expect(await db.raidContribution.findUnique({ where: { raidId_characterId: { raidId: r1.id, characterId: a.id } } })).toMatchObject({ triviaDamage: 5000n });
  });

  it("each right answer hits for its rarity; the kill is awarded exactly once; everyone who hit gets the reward", async () => {
    const [x, y, z] = await Promise.all([2, 3, 4].map(makeCharacter));
    const raid = await raidMod.ensureRaid();
    await db.raid.update({ where: { id: raid.id }, data: { hp: 2000n } });
    expect((await strike(z, "common"))?.dealt).toBe(100);
    // two mythic strikes at once, each big enough to kill what's left
    await db.raid.update({ where: { id: raid.id }, data: { hp: 900n } });
    const results = await Promise.all([x, y].map((c) => strike(c, "mythic")));
    expect(results.filter((r) => r?.killed)).toHaveLength(1);
    const after = await db.raid.findUniqueOrThrow({ where: { id: raid.id } });
    expect(after.status).toBe("killed");
    expect(Number(after.hp)).toBe(0);
    // the strike that lands after the kill hits nothing (that hero never hit it)
    expect(results.filter((r) => r === null)).toHaveLength(1);
    const hitters = [z, ...[x, y].filter((_, i) => results[i])];
    // Carnage → Venom (Mythic) for everyone who hit it, a letter and the boss title
    for (const c of hitters) {
      expect(await db.characterPet.findUnique({ where: { characterId_petId: { characterId: c.id, petId: "pet-venom" } } })).toMatchObject({ grade: "mythic" });
      expect(await db.mail.count({ where: { characterId: c.id, key: `raid-kill-${raid.id}` } })).toBe(1);
      expect((await db.character.findUniqueOrThrow({ where: { id: c.id } })).titles).toContain("Carnage Wrangler");
    }
    // no live boss → strikes miss until the next one arrives
    expect(await strike(x, "rare")).toBeNull();
  });

  it("the next boss arrives after a kill and drops its Gundam piece", async () => {
    const c = await makeCharacter(5);
    const first = await raidMod.ensureRaid();
    await db.raid.update({ where: { id: first.id }, data: { hp: 0n, status: "killed", killedAt: new Date() } });
    const next = await raidMod.ensureRaid();
    expect(next).toMatchObject({ weekKey: "main-2", bossId: "char-zaku" });
    expect(Number(next.hp)).toBe(Number(next.maxHp));
    await db.raid.update({ where: { id: next.id }, data: { hp: 50n } });
    expect((await strike(c, "epic"))?.killed).toBe(true);
    expect(await db.item.count({ where: { characterId: c.id, tier: "lasauge", baseType: "gundam-chest" } })).toBe(1);
    const state = await raidMod.raidState(c);
    expect(state.boss.id).toBe("gouf");
    expect(state.celebrate).toMatchObject({ boss: "Char's Zaku", reward: { id: "gundam-chest" } });
  });
});

describe("simple-game conversion", () => {
  it("takes off battle gear, gives every Mythic as a cosmetic, and keeps a worn Mythic on as its cosmetic", async () => {
    const user = await db.user.create({ data: { id: `${tag}-conv`, name: "t", email: `${tag}-conv@x.test`, emailVerified: true } });
    const c = await db.character.create({ data: { userId: user.id, name: `${tag}cv`, nameKey: `${tag}cv`, class: "ROGUE", appearance: {}, level: 20 } });
    const unique = MYTHIC_COSMETICS.find((u) => !["weapon", "offhand"].includes(u.slot))!;
    await db.item.deleteMany({ where: { uniqueId: unique.id } });
    await db.item.createMany({
      data: [
        { characterId: c.id, slot: "chest", tier: "epic", baseType: "Vest", name: "Epic Vest", itemLevel: 20, stats: {}, equipped: true, source: "t" },
        { characterId: c.id, slot: unique.slot, tier: "mythic", baseType: "Unique", name: unique.name, itemLevel: 20, stats: {}, uniqueId: unique.id, equipped: true, source: "t" },
      ],
    });
    const done = await ensureSimple(c);
    expect(done.simpleVersion).toBe(SIMPLE_VERSION);
    expect(await db.item.count({ where: { characterId: c.id, equipped: true, tier: { not: "lasauge" } } })).toBe(0);
    expect(await db.item.count({ where: { characterId: c.id, tier: "lasauge" } })).toBe(STARTER_COSMETICS.length);
    const worn = await db.item.findMany({ where: { characterId: c.id, equipped: true } });
    expect(equippedTiers(worn)[unique.slot]).toBe(`lasauge@${unique.id}`);
    // first visit fires several requests at once: still one copy of each
    await db.character.update({ where: { id: c.id }, data: { simpleVersion: 0 } });
    await Promise.all([1, 2, 3].map(() => ensureSimple({ ...c, simpleVersion: 0 })));
    expect(await db.item.count({ where: { characterId: c.id, tier: "lasauge" } })).toBe(STARTER_COSMETICS.length);
    // running it again changes nothing
    await ensureSimple(done);
    expect(await db.item.count({ where: { characterId: c.id, tier: "lasauge" } })).toBe(STARTER_COSMETICS.length);
  });

  it("the daily reward is always something new", async () => {
    const c = await makeCharacter(6);
    const got = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const r = await db.$transaction((tx) => grantDailyReward(tx, c, "2026-12-04"));
      expect(r).not.toBeNull();
      expect(got.has(r!.id)).toBe(false);
      if (r!.kind === "cosmetic") expect(SHOP_COSMETICS.some((u) => u.id === r!.id)).toBe(true);
      got.add(r!.id);
    }
  });

  it("weapons and off-hands only fit their own class; a class change takes the old one off", async () => {
    const c = await makeCharacter(7);
    await db.character.update({ where: { id: c.id }, data: { simpleVersion: 0 } });
    await ensureSimple({ ...c, simpleVersion: 0 });
    await expect(wearCosmetic(c, { id: "bow-of-light" })).rejects.toThrow(/Hunters/);
    await wearCosmetic(c, { id: "guardian-greatstaff" });
    await wearCosmetic(c, { id: "cs-rifle" }).catch(() => {}); // any-class weapon: allowed
    await wearCosmetic(c, { id: "hylian-tome" });
    const hunter = await db.character.update({ where: { id: c.id }, data: { class: "HUNTER" } });
    await db.$transaction((tx) => takeOffOtherClassGear(tx, hunter));
    expect(await db.item.count({ where: { characterId: c.id, equipped: true, baseType: { in: ["guardian-greatstaff", "hylian-tome"] } } })).toBe(0);
    expect(await db.item.count({ where: { characterId: c.id, equipped: true, baseType: "cs-rifle" } })).toBe(1);
  });

  it("everyone who finished the Dec 3 quest gets the V-Fin Gundam Helmet", async () => {
    const [played, skipped] = await Promise.all([8, 9].map(makeCharacter));
    await db.run.create({ data: { characterId: played.id, dayKey: "2026-12-03", finishedAt: new Date() } });
    await db.character.updateMany({ where: { id: { in: [played.id, skipped.id] } }, data: { simpleVersion: 1 } });
    await Promise.all([played, skipped].map((c) => ensureSimple({ ...c, simpleVersion: 1 })));
    expect(await db.item.count({ where: { characterId: played.id, baseType: "gundam-helmet" } })).toBe(1);
    expect(await db.item.count({ where: { characterId: skipped.id, baseType: "gundam-helmet" } })).toBe(0);
  });

  it("every hero has every gift set and can put a whole set on at once", async () => {
    const c = await makeCharacter(10);
    await db.character.update({ where: { id: c.id }, data: { simpleVersion: 0 } });
    await ensureSimple({ ...c, simpleVersion: 0 });
    const w = await wardrobe(c);
    for (const name of GIFT_SETS) expect(w.sets.find((s) => s.name === name)?.pieces.every((p) => p.owned)).toBe(true);
    // shop sets are still to collect
    expect(w.sets.find((s) => s.name === "Final Fantasy")?.pieces.some((p) => !p.owned)).toBe(true);
    await wearSet(c, "Zelda");
    const on = (await wardrobe(c)).pieces.filter((p) => p.equipped);
    expect(on.length).toBe(w.sets.find((s) => s.name === "Zelda")!.pieces.length);
    expect(on.every((p) => p.set === "Zelda")).toBe(true);
  });
});
