/** The Shop: cosmetics bought one piece at a time with gold or Essence (needs Postgres). */
import { afterAll, describe, expect, it } from "vitest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://lasauge:lasauge@localhost:5432/lasauge_test";

const { db } = await import("@/lib/server/db");
const { buyCosmetic, shopCatalog } = await import("@/lib/server/shop");
const { SHOP_COSMETICS, SHOP_BY_ID } = await import("@/lib/gear/uniques");
const { equippedTiers } = await import("@/lib/server/character");

const tag = `sh${Date.now()}`;
afterAll(async () => {
  await db.user.deleteMany({ where: { id: { startsWith: tag } } });
  await db.$disconnect();
});

async function hero(n: string, cls: "WARRIOR" | "WIZARD", gold: number, essence: number) {
  const user = await db.user.create({ data: { id: `${tag}-${n}`, name: n, email: `${tag}-${n}@x.test`, emailVerified: true } });
  return db.character.create({ data: { userId: user.id, name: `${tag}${n}`, nameKey: `${tag}${n}`.toLowerCase(), class: cls, appearance: {}, level: 3, gold, essence } });
}

describe("shop", () => {
  it("prices: every piece costs ≥100 gold or ≥1000 Essence, and they differ by piece", () => {
    for (const u of SHOP_COSMETICS) {
      expect(u.price.gold).toBeGreaterThanOrEqual(100);
      expect(u.price.essence).toBeGreaterThanOrEqual(1000);
    }
    expect(new Set(SHOP_COSMETICS.map((u) => u.price.gold)).size).toBeGreaterThan(4);
    // one weapon per class, all the same price
    expect(new Set(SHOP_COSMETICS.filter((u) => u.slot === "weapon").map((u) => `${u.price.gold}/${u.price.essence}`)).size).toBe(1);
    for (const set of ["Final Fantasy", "Transformers", "Pokémon"]) {
      const pieces = SHOP_COSMETICS.filter((u) => u.set === set);
      expect(pieces.filter((u) => u.slot === "weapon").map((u) => u.cls).sort()).toEqual(["hunter", "rogue", "shaman", "warrior", "wizard"]);
      expect(pieces.filter((u) => u.slot !== "weapon").map((u) => u.slot).sort()).toEqual(["belt", "boots", "cape", "chest", "gloves", "helmet", "pants"]);
    }
  });

  it("buys with gold or with Essence, only charging that currency, and the piece can be worn", async () => {
    const h = await hero("a", "WARRIOR", 1000, 10_000);
    const belt = SHOP_BY_ID["ff-materia-belt"], helm = SHOP_BY_ID["ff-dragoon-helm"];
    const r1 = await buyCosmetic(h, belt.id, "gold");
    expect(r1).toMatchObject({ gold: 1000 - belt.price.gold, essence: 10_000 });
    const r2 = await buyCosmetic(h, helm.id, "essence");
    expect(r2).toMatchObject({ gold: 1000 - belt.price.gold, essence: 10_000 - helm.price.essence });
    const items = await db.item.findMany({ where: { characterId: h.id } });
    expect(items.map((i) => i.baseType).sort()).toEqual([helm.id, belt.id].sort());
    expect(items.every((i) => i.tier === "lasauge" && !i.equipped)).toBe(true);
    await db.item.updateMany({ where: { characterId: h.id }, data: { equipped: true } });
    expect(equippedTiers(await db.item.findMany({ where: { characterId: h.id } }))).toMatchObject({ belt: `lasauge@${belt.id}`, helmet: `lasauge@${helm.id}` });
    const cat = await shopCatalog(await db.character.findUniqueOrThrow({ where: { id: h.id } }));
    expect(cat.items.filter((i) => i.owned).map((i) => i.id).sort()).toEqual([helm.id, belt.id].sort());
  });

  it("refuses: not enough money, owning it already, another class's weapon, unknown items", async () => {
    const h = await hero("b", "WIZARD", 120, 900);
    await expect(buyCosmetic(h, "ff-soldier-uniform", "gold")).rejects.toThrow(/Not enough gold/);
    await expect(buyCosmetic(h, "ff-materia-belt", "essence")).rejects.toThrow(/Not enough Essence/);
    await expect(buyCosmetic(h, "ff-buster-blade", "gold")).rejects.toThrow(/Only a Warrior/);
    await expect(buyCosmetic(h, "nope", "gold")).rejects.toThrow(/isn't sold/);
    await buyCosmetic(h, "ff-materia-belt", "gold");
    await db.character.update({ where: { id: h.id }, data: { gold: 5000 } });
    await expect(buyCosmetic(h, "ff-materia-belt", "gold")).rejects.toThrow(/already own/);
    const c = await db.character.findUniqueOrThrow({ where: { id: h.id } });
    expect([c.gold, c.essence]).toEqual([5000, 900]);
    const cat = await shopCatalog(c);
    expect(cat.items.find((i) => i.id === "ff-crystal-rod")!.forYou).toBe(true);
    expect(cat.items.find((i) => i.id === "ff-buster-blade")!.forYou).toBe(false);
  });

  it("a double tap buys (and charges) only once", async () => {
    const h = await hero("c", "WARRIOR", 2000, 0);
    const res = await Promise.allSettled([buyCosmetic(h, "ff-buster-blade", "gold"), buyCosmetic(h, "ff-buster-blade", "gold")]);
    expect(res.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await db.character.findUniqueOrThrow({ where: { id: h.id } })).gold).toBe(2000 - SHOP_BY_ID["ff-buster-blade"].price.gold);
    expect(await db.item.count({ where: { characterId: h.id } })).toBe(1);
  });
});
