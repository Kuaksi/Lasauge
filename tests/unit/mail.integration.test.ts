/** In-game mail: letters with an item or a whole cosmetic set, claimed exactly once (needs Postgres). */
import { afterAll, describe, expect, it } from "vitest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://lasauge:lasauge@localhost:5432/lasauge_test";

const { db } = await import("@/lib/server/db");
const { inbox, claimMail, readMail, unreadMail } = await import("@/lib/server/mail");
const { GIFT_COSMETICS, GIFT_SETS } = await import("@/lib/gear/uniques");
const { SET_CHOICE_GIFT } = await import("@/lib/game/gifts");
const { equipItem } = await import("@/lib/server/items");

const tag = `ml${Date.now()}`;

afterAll(async () => {
  await db.user.deleteMany({ where: { id: { startsWith: tag } } });
  await db.$disconnect();
});

async function hero() {
  const user = await db.user.create({ data: { id: `${tag}-u`, name: "t", email: `${tag}@x.test`, emailVerified: true } });
  return db.character.create({ data: { userId: user.id, name: tag, nameKey: tag, class: "ROGUE", appearance: {}, level: 12 } });
}

describe("mail", () => {
  it("a cosmetic set arrives as one letter and every piece lands in the bag, once", async () => {
    const c = await hero();
    const ids = GIFT_COSMETICS.filter((g) => g.set === "Assassin's Creed").map((g) => g.id);
    expect(ids).toHaveLength(7);
    const m = await db.mail.create({ data: { characterId: c.id, key: "set", from: "Test", subject: "Set", body: "Hi", attachment: { kind: "cosmetics", set: "Assassin's Creed", ids } } });
    expect(await unreadMail(c.id)).toBe(1);
    const [letter] = await inbox(c);
    expect(letter.attachment).toMatchObject({ tier: "lasauge", count: 7 });

    await readMail(c, m.id);
    expect(await unreadMail(c.id)).toBe(1); // read, but the set is still waiting to be claimed
    const got = await claimMail(c, m.id);
    expect(got.items.map((i) => i.cosmeticId).sort()).toEqual([...ids].sort());
    expect(got.items.every((i) => i.tier === "lasauge" && Object.keys(i.stats).length === 0)).toBe(true);
    await expect(claimMail(c, m.id)).rejects.toThrow(/Already claimed/);
    expect(await unreadMail(c.id)).toBe(0);
    expect(await db.item.count({ where: { characterId: c.id, tier: "lasauge" } })).toBe(7);
    // cosmetics can be worn at any level: this level-12 hero wears the cape (real capes unlock at 15)
    const cape = got.items.find((i) => i.slot === "cape")!;
    expect((await equipItem(c, cape.id)).equipped).toBe(true);
  });

  it("an item letter gives that Mythic one-of-a-kind", async () => {
    const c = await db.character.findUniqueOrThrow({ where: { nameKey: tag } });
    await db.item.deleteMany({ where: { uniqueId: "creed-hood" } });
    const m = await db.mail.create({ data: { characterId: c.id, key: "item", from: "Test", subject: "Item", body: "Hi", attachment: { kind: "item", tier: "mythic", slot: "helmet", uniqueId: "creed-hood" } } });
    const got = await claimMail(c, m.id);
    expect(got.items).toHaveLength(1);
    expect(got.items[0]).toMatchObject({ tier: "mythic", uniqueId: "creed-hood" });
  });

  it("the set-choice gift offers all 10 sets and gives only the one you pick", async () => {
    const c = await db.character.findUniqueOrThrow({ where: { nameKey: tag } });
    expect(GIFT_SETS).toHaveLength(10);
    const g = SET_CHOICE_GIFT;
    const m = await db.mail.create({ data: { characterId: c.id, key: g.key, from: g.from, subject: g.subject, body: g.body, attachment: g.attachment } });
    const letter = (await inbox(c)).find((l) => l.id === m.id)!;
    expect(letter.attachment?.choices?.map((x) => x.set)).toEqual(GIFT_SETS);
    expect(letter.attachment?.choices?.every((x) => x.pieces.length >= 5)).toBe(true);
    await expect(claimMail(c, m.id)).rejects.toThrow(/Pick one/);
    await expect(claimMail(c, m.id, "Nope")).rejects.toThrow(/Pick one/);
    const before = await db.item.count({ where: { characterId: c.id, tier: "lasauge" } });
    const got = await claimMail(c, m.id, "El Bolo");
    const bolo = GIFT_COSMETICS.filter((x) => x.set === "El Bolo").map((x) => x.id);
    expect(got.items.map((i) => i.cosmeticId).sort()).toEqual([...bolo].sort());
    await expect(claimMail(c, m.id, "Zelda")).rejects.toThrow(/Already claimed/);
    expect(await db.item.count({ where: { characterId: c.id, tier: "lasauge" } })).toBe(before + bolo.length);
    expect((await inbox(c)).find((l) => l.id === m.id)!.attachment?.chosen).toBe("El Bolo");
  });
});
