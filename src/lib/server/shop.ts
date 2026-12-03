import "server-only";
import type { Character } from "@/generated/prisma/client";
import { fromDbClass } from "@/lib/character/classes";
import { SHOP_BY_ID, SHOP_COSMETICS } from "@/lib/gear/uniques";
import { SHOP_DROPS, dropsAt, isDropped } from "@/lib/game/shop";
import { formatDayShort } from "@/lib/time/day";
import { HttpError } from "./api";
import { db } from "./db";
import { createDrop } from "./drops";
import { itemView } from "./run";

export type Currency = "gold" | "essence";

/** Everything on sale, what the hero already owns, and their purse. */
export async function shopCatalog(character: Character, now: Date = new Date()) {
  const cls = fromDbClass(character.class);
  const owned = await db.item.findMany({
    where: { characterId: character.id, tier: "lasauge", baseType: { in: SHOP_COSMETICS.map((u) => u.id) } },
    select: { baseType: true },
  });
  const have = new Set(owned.map((o) => o.baseType));
  const sets = [...new Set(SHOP_COSMETICS.map((u) => u.set))];
  return {
    cls,
    gold: character.gold,
    essence: character.essence,
    now: now.toISOString(),
    /** every collection, in order; upcoming ones are a teaser (a silhouette + countdown) until they drop */
    collections: sets.map((set) => ({
      set,
      live: isDropped(set, now),
      dropsAt: dropsAt(set)?.toISOString() ?? null,
      /** what the silhouette wears before the drop (pieces for your class) */
      teaser: isDropped(set, now) ? [] : SHOP_COSMETICS.filter((u) => u.set === set && (!u.cls || u.cls === cls)).map((u) => ({ id: u.id, slot: u.slot })),
    })),
    items: SHOP_COSMETICS.filter((u) => isDropped(u.set, now)).map((u) => ({
      id: u.id, set: u.set, name: u.name, slot: u.slot, cls: u.cls, lore: u.lore, price: u.price,
      owned: have.has(u.id),
      /** class weapons can only be bought by that class */
      forYou: !u.cls || u.cls === cls,
    })),
  };
}

/** Buy one piece with gold or Essence. Each hero can own each piece once. */
export async function buyCosmetic(character: Character, id: string, currency: Currency, now: Date = new Date()) {
  const u = SHOP_BY_ID[id];
  if (!u) throw new HttpError(404, "That isn't sold here.");
  if (!isDropped(u.set, now)) throw new HttpError(403, `The ${u.set} collection drops on ${formatDayShort(SHOP_DROPS[u.set])}.`);
  const cost = u.price[currency];
  return db.$transaction(async (tx) => {
    // one purchase at a time per hero (no double buys from double taps)
    await tx.$queryRaw`SELECT id FROM "Character" WHERE id = ${character.id} FOR UPDATE`;
    const c = await tx.character.findUniqueOrThrow({ where: { id: character.id } });
    const cls = fromDbClass(c.class);
    if (u.cls && u.cls !== cls) throw new HttpError(403, `Only a ${u.cls[0].toUpperCase()}${u.cls.slice(1)} can wield that.`);
    if (await tx.item.findFirst({ where: { characterId: c.id, tier: "lasauge", baseType: id }, select: { id: true } })) throw new HttpError(409, "You already own that.");
    const paid = await tx.character.updateMany({ where: { id: c.id, [currency]: { gte: cost } }, data: { [currency]: { decrement: cost } } });
    if (!paid.count) throw new HttpError(400, currency === "gold" ? "Not enough gold." : "Not enough Essence.");
    const item = await createDrop(tx, { characterId: c.id, cls, slot: u.slot, tier: "lasauge", itemLevel: c.level, source: `shop-${currency}`, lasaugeId: id });
    const after = await tx.character.findUniqueOrThrow({ where: { id: c.id }, select: { gold: true, essence: true } });
    return { item: itemView(item, cls), gold: after.gold, essence: after.essence };
  });
}
