import "server-only";
import { SLOT_META, type Slot } from "@/lib/game/config";
import type { Character } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { db } from "./db";

/** Equip an item from the bag, unequipping whatever was in that slot. */
export async function equipItem(character: Character, itemId: string) {
  return db.$transaction(async (tx) => {
    const item = await tx.item.findFirst({ where: { id: itemId, characterId: character.id } });
    if (!item) throw new HttpError(404, "Item not found.");
    const meta = SLOT_META[item.slot as Slot];
    if (character.level < meta.unlockLevel) throw new HttpError(400, `${meta.label} slot unlocks at level ${meta.unlockLevel}.`);
    if (item.equipped) return item;
    await tx.item.updateMany({ where: { characterId: character.id, slot: item.slot, equipped: true }, data: { equipped: false } });
    return tx.item.update({ where: { id: item.id }, data: { equipped: true } });
  });
}
