import "server-only";
import { dayKeyFor } from "@/lib/time/day";
import { blessingsFor } from "@/lib/game/blessings";
import { parseAppearance } from "@/lib/character/appearance";
import { SLOT_META, type Slot } from "@/lib/game/config";
import type { Character } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { db } from "./db";
import { fromDbClass } from "@/lib/character/classes";
import { GEAR, type Tier } from "@/lib/game/config";
import { buildProfile } from "@/lib/combat/profile";
import { itemView } from "./run";
import { activeSetBonuses } from "@/lib/gear/sets";

/** Equip an item from the bag, unequipping whatever was in that slot. */
export async function equipItem(character: Character, itemId: string) {
  return db.$transaction(async (tx) => {
    const item = await tx.item.findFirst({ where: { id: itemId, characterId: character.id } });
    if (!item) throw new HttpError(404, "Item not found.");
    const meta = SLOT_META[item.slot as Slot];
    // LASAUGE! cosmetics are worn over real gear: each only replaces the same kind in that slot. They have no
    // stats, so they can be worn in any slot from level 1.
    const cosmetic = item.tier === "lasauge";
    if (!cosmetic && character.level < meta.unlockLevel) throw new HttpError(400, `${meta.label} slot unlocks at level ${meta.unlockLevel}.`);
    if (item.equipped) return item;
    await tx.item.updateMany({
      where: { characterId: character.id, slot: item.slot, equipped: true, tier: cosmetic ? "lasauge" : { not: "lasauge" } },
      data: { equipped: false },
    });
    return tx.item.update({ where: { id: item.id }, data: { equipped: true } });
  });
}


export async function inventory(character: Character) {
  const cls = fromDbClass(character.class);
  const items = await db.item.findMany({ where: { characterId: character.id }, orderBy: [{ equipped: "desc" }, { createdAt: "desc" }] });
  const equipped = items.filter((i) => i.equipped);
  const stats = buildProfile(character.name, cls, character.level, equipped, character.talents, { race: parseAppearance(character.appearance).race, party: character.party, loadout: character.loadout, blessings: blessingsFor(character.blessings, dayKeyFor()) }).stats;
  return {
    cls,
    level: character.level,
    gold: character.gold,
    essence: character.essence,
    bagSize: character.bagSize,
    items: items.map((i) => itemView(i, cls)),
    stats,
    sets: activeSetBonuses(equipped).map(({ set, count }) => ({ id: set.id, name: set.name, build: set.build, count, bonuses: set.bonuses.map((b) => ({ pieces: b.pieces, text: b.text })) })),
  };
}

export async function unequipItem(character: Character, itemId: string) {
  const res = await db.item.updateMany({ where: { id: itemId, characterId: character.id, equipped: true }, data: { equipped: false } });
  if (res.count === 0) throw new HttpError(404, "Item not equipped.");
}

export async function salvageItems(character: Character, itemIds: string[]) {
  return db.$transaction(async (tx) => {
    const items = await tx.item.findMany({ where: { id: { in: itemIds }, characterId: character.id, equipped: false } });
    if (items.length === 0) throw new HttpError(400, "Nothing to salvage (equipped items can't be salvaged).");
    const essence = items.reduce((sum, it) => sum + GEAR.salvageValue[it.tier as Tier] + it.upgradeLevel * 5, 0);
    await tx.item.deleteMany({ where: { id: { in: items.map((i) => i.id) } } });
    await tx.character.update({ where: { id: character.id }, data: { essence: { increment: essence } } });
    return { salvaged: items.length, essence };
  });
}

export async function upgradeItem(character: Character, itemId: string) {
  return db.$transaction(async (tx) => {
    const item = await tx.item.findFirst({ where: { id: itemId, characterId: character.id } });
    if (!item) throw new HttpError(404, "Item not found.");
    if (!item.equipped) throw new HttpError(400, "Equip an item before upgrading it.");
    if (item.upgradeLevel >= GEAR.maxUpgrade) throw new HttpError(400, "Already at +10.");
    const cost = GEAR.upgradeCost(item.upgradeLevel, item.itemLevel);
    const paid = await tx.character.updateMany({ where: { id: character.id, essence: { gte: cost } }, data: { essence: { decrement: cost } } });
    if (paid.count === 0) throw new HttpError(400, `Not enough Essence (needs ${cost}).`);
    const updated = await tx.item.update({ where: { id: item.id }, data: { upgradeLevel: { increment: 1 } } });
    return { item: itemView(updated, fromDbClass(character.class)), cost };
  });
}
