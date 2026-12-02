/** Daily #1 gets a silly cosmetic + title by mail, once per day (needs Postgres). */
import { afterAll, describe, expect, it } from "vitest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://lasauge:lasauge@localhost:5432/lasauge_test";

const { db } = await import("@/lib/server/db");
const { awardDailyChampions, CHAMPION_TITLE } = await import("@/lib/server/champions");
const { FUNNY_COSMETICS } = await import("@/lib/gear/uniques");

const tag = `ch${Date.now()}`;
const now = new Date("2031-01-10T15:00:00Z");
afterAll(async () => {
  await db.user.deleteMany({ where: { id: { startsWith: tag } } });
  await db.$disconnect();
});

async function hero(n: string) {
  const user = await db.user.create({ data: { id: `${tag}-${n}`, name: n, email: `${tag}-${n}@x.test`, emailVerified: true } });
  return db.character.create({ data: { userId: user.id, name: `${tag}${n}`, nameKey: `${tag}${n}`.toLowerCase(), class: "WIZARD", appearance: {}, level: 3 } });
}

describe("daily champions", () => {
  it("the day's #1 gets a funny cosmetic they don't own and the title; only once per day", async () => {
    const a = await hero("a"), b = await hero("b");
    await db.run.createMany({ data: [
      { characterId: a.id, dayKey: "2031-01-08", totalScore: 900, finishedAt: new Date("2031-01-08T20:00:00Z") },
      { characterId: b.id, dayKey: "2031-01-08", totalScore: 500, finishedAt: new Date("2031-01-08T19:00:00Z") },
      { characterId: b.id, dayKey: "2031-01-09", totalScore: 700, finishedAt: new Date("2031-01-09T19:00:00Z") },
      { characterId: a.id, dayKey: "2031-01-10", totalScore: 999, finishedAt: new Date("2031-01-10T12:00:00Z") }, // today: not over yet
    ] });
    // a already owns the first funny piece: it must not be picked
    await db.item.create({ data: { characterId: a.id, slot: FUNNY_COSMETICS[0].slot, tier: "lasauge", baseType: FUNNY_COSMETICS[0].id, name: "x", itemLevel: 1, stats: {}, source: "test" } });
    const sent = await awardDailyChampions(now, { rand: () => 0 });
    expect(sent.map((s) => [s.day, s.name])).toEqual([["2031-01-08", a.name], ["2031-01-09", b.name]]);
    expect(sent[0].prize).toBe(FUNNY_COSMETICS[1].id);
    const letter = await db.mail.findFirstOrThrow({ where: { characterId: a.id, key: "daily-champion-2031-01-08" } });
    expect(letter.attachment).toMatchObject({ kind: "cosmetics", ids: [FUNNY_COSMETICS[1].id] });
    expect((await db.character.findUniqueOrThrow({ where: { id: b.id } })).titles).toContain(CHAMPION_TITLE);
    expect(await awardDailyChampions(now)).toEqual([]);
  });
});
