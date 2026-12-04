import "server-only";
import { SLOTS, type Slot } from "@/lib/game/config";
import { DAILY_REWARD_COSMETICS, LASAUGE_BY_ID, MYTHIC_COSMETICS, UNIQUE_BY_ID } from "@/lib/gear/uniques";
import { PETS, PET_BY_ID, partyEntry, parsePartyEntry, type PetGrade } from "@/lib/game/pets";
import type { Character } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { db } from "./db";

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
type Client = Tx | typeof db;

/** Give a hero one cosmetic (once — owning it already is a no-op). Returns true if it was new. */
export async function grantCosmetic(tx: Client, characterId: string, id: string, source: string): Promise<boolean> {
  const def = LASAUGE_BY_ID[id];
  if (!def) return false;
  const owned = await tx.item.findFirst({ where: { characterId, tier: "lasauge", baseType: id }, select: { id: true } });
  if (owned) return false;
  await tx.item.create({
    data: { characterId, slot: def.slot, tier: "lasauge", baseType: id, name: def.name, itemLevel: 1, stats: {}, uniqueEffect: null, setId: null, uniqueId: null, source },
  });
  return true;
}

/** Give a hero a pet (Mythic grade for raid rewards). Returns true if it was new. */
export async function grantPet(tx: Client, c: Pick<Character, "id" | "party">, petId: string, grade: PetGrade, source: string): Promise<boolean> {
  if (!PET_BY_ID[petId]) return false;
  const had = await tx.characterPet.findUnique({ where: { characterId_petId: { characterId: c.id, petId } }, select: { petId: true } });
  if (had) {
    await tx.characterPet.update({ where: { characterId_petId: { characterId: c.id, petId } }, data: { grade } });
    return false;
  }
  await tx.characterPet.create({ data: { characterId: c.id, petId, source, grade } });
  // no pet following you yet: this one does
  const party = Array.isArray(c.party) ? (c.party as string[]) : [];
  if (!party.length) await tx.character.update({ where: { id: c.id }, data: { party: [partyEntry(petId, grade)] } });
  return true;
}

/**
 * The simple-game version of a hero. Bumped once per hero, lazily on their first page load:
 *  1. take off all old battle gear (cosmetics stay on),
 *  2. every hero owns every Mythic one-of-a-kind as a cosmetic,
 *  3. a Mythic / LASAUGE! item they were wearing is put back on as its cosmetic, so their look doesn't change.
 */
export const SIMPLE_VERSION = 1;
export async function ensureSimple(c: Character): Promise<Character> {
  if (c.simpleVersion >= SIMPLE_VERSION) return c;
  return db.$transaction(async (tx) => {
    // pages and API calls convert at the same time on a hero's first visit: one at a time per hero
    await tx.$queryRaw`SELECT id FROM "Character" WHERE id = ${c.id} FOR UPDATE`;
    const fresh = await tx.character.findUniqueOrThrow({ where: { id: c.id } });
    if (fresh.simpleVersion >= SIMPLE_VERSION) return fresh;
    const items = await tx.item.findMany({ where: { characterId: c.id }, select: { id: true, slot: true, tier: true, baseType: true, uniqueId: true, equipped: true } });
    const ownedCosmetics = new Set(items.filter((i) => i.tier === "lasauge").map((i) => i.baseType));
    const wear: { slot: string; id: string }[] = [];
    const coveredSlots = new Set(items.filter((i) => i.equipped && i.tier === "lasauge").map((i) => i.slot));
    for (const it of items) {
      if (it.tier === "lasauge" || !it.uniqueId || !LASAUGE_BY_ID[it.uniqueId]) continue;
      if (!ownedCosmetics.has(it.uniqueId)) {
        await grantCosmetic(tx, c.id, it.uniqueId, "simple-owned");
        ownedCosmetics.add(it.uniqueId);
      }
      if (it.equipped && !coveredSlots.has(it.slot)) wear.push({ slot: it.slot, id: it.uniqueId });
    }
    for (const u of MYTHIC_COSMETICS) if (!ownedCosmetics.has(u.id)) await grantCosmetic(tx, c.id, u.id, "simple-mythic");
    await tx.item.updateMany({ where: { characterId: c.id, equipped: true, tier: { not: "lasauge" } }, data: { equipped: false } });
    for (const w of wear) await tx.item.updateMany({ where: { characterId: c.id, tier: "lasauge", baseType: w.id }, data: { equipped: true } });
    // one copy of each cosmetic (keep the worn one)
    await tx.$executeRaw`DELETE FROM "Item" i WHERE i."characterId" = ${c.id} AND i.tier = 'lasauge' AND EXISTS (
      SELECT 1 FROM "Item" j WHERE j."characterId" = i."characterId" AND j.tier = 'lasauge' AND j."baseType" = i."baseType" AND j.id <> i.id
        AND (j.equipped, j."createdAt", j.id) > (i.equipped, i."createdAt", i.id))`;
    return tx.character.update({ where: { id: c.id }, data: { simpleVersion: SIMPLE_VERSION } });
  });
}

/** The wardrobe: every cosmetic the hero owns, by slot, and what's worn. */
export async function wardrobe(c: Character) {
  const items = await db.item.findMany({ where: { characterId: c.id, tier: "lasauge" }, orderBy: { createdAt: "asc" }, select: { baseType: true, slot: true, equipped: true } });
  const pieces = items
    .filter((i) => LASAUGE_BY_ID[i.baseType])
    .map((i) => {
      const d = LASAUGE_BY_ID[i.baseType] as (typeof LASAUGE_BY_ID)[string] & { set?: string };
      return { id: d.id, name: d.name, slot: d.slot as Slot, lore: d.lore, set: d.set ?? (UNIQUE_BY_ID[d.id] ? "Mythic" : null), mythic: !!UNIQUE_BY_ID[d.id], equipped: i.equipped };
    });
  const pets = await db.characterPet.findMany({ where: { characterId: c.id }, orderBy: { obtainedAt: "asc" } });
  const following = Array.isArray(c.party) && (c.party as string[]).length ? parsePartyEntry((c.party as string[])[0]).id : null;
  return {
    pieces,
    pets: pets
      .filter((p) => PET_BY_ID[p.petId])
      .map((p) => ({ id: p.petId, name: PET_BY_ID[p.petId].name, sprite: PET_BY_ID[p.petId].sprite, grade: p.grade, following: p.petId === following })),
  };
}

/** Wear a cosmetic in its slot (taking off whatever was there), or clear a slot. */
export async function wearCosmetic(c: Character, input: { id?: string | null; slot?: string }) {
  await db.$transaction(async (tx) => {
    if (input.id) {
      const it = await tx.item.findFirst({ where: { characterId: c.id, tier: "lasauge", baseType: input.id } });
      if (!it) throw new HttpError(404, "You don't own that cosmetic.");
      await tx.item.updateMany({ where: { characterId: c.id, slot: it.slot, equipped: true }, data: { equipped: false } });
      await tx.item.update({ where: { id: it.id }, data: { equipped: true } });
    } else {
      if (!input.slot || !(SLOTS as readonly string[]).includes(input.slot)) throw new HttpError(400, "Pick a slot.");
      await tx.item.updateMany({ where: { characterId: c.id, slot: input.slot, equipped: true }, data: { equipped: false } });
    }
  });
}

/** Choose the pet that follows you around (or none). */
export async function followPet(c: Character, petId: string | null) {
  if (!petId) {
    await db.character.update({ where: { id: c.id }, data: { party: [] } });
    return;
  }
  const owned = await db.characterPet.findUnique({ where: { characterId_petId: { characterId: c.id, petId } } });
  if (!owned) throw new HttpError(403, "You don't have that pet.");
  await db.character.update({ where: { id: c.id }, data: { party: [partyEntry(petId, (owned.grade as PetGrade) ?? "common")] } });
}

export type DailyReward = { kind: "cosmetic"; id: string; name: string; slot: Slot } | { kind: "pet"; id: string; name: string; sprite: string };

/** Pets that can come as a daily reward: the ones from the old campaign zones (not raid/event bosses). */
const DAILY_REWARD_PETS = PETS.filter((p) => p.zone <= 5);

/**
 * Finishing the daily quest: one random cosmetic or pet the hero doesn't own yet (about 1 in 4 is a pet).
 * Null once they own everything.
 */
export async function grantDailyReward(tx: Tx, c: Pick<Character, "id" | "party">, dayKey: string, rand: () => number = Math.random): Promise<DailyReward | null> {
  const [items, pets] = await Promise.all([
    tx.item.findMany({ where: { characterId: c.id, tier: "lasauge" }, select: { baseType: true } }),
    tx.characterPet.findMany({ where: { characterId: c.id }, select: { petId: true } }),
  ]);
  const have = new Set(items.map((i) => i.baseType));
  const havePets = new Set(pets.map((p) => p.petId));
  const cosmetics = DAILY_REWARD_COSMETICS.filter((u) => !have.has(u.id));
  const petPool = DAILY_REWARD_PETS.filter((p) => !havePets.has(p.id));
  const wantPet = petPool.length > 0 && (cosmetics.length === 0 || rand() < 0.25);
  if (wantPet) {
    const p = petPool[Math.floor(rand() * petPool.length)];
    await grantPet(tx, c, p.id, "common", `daily-${dayKey}`);
    return { kind: "pet", id: p.id, name: p.name, sprite: p.sprite };
  }
  if (!cosmetics.length) return null;
  const u = cosmetics[Math.floor(rand() * cosmetics.length)];
  await grantCosmetic(tx, c.id, u.id, `daily-${dayKey}`);
  return { kind: "cosmetic", id: u.id, name: u.name, slot: u.slot };
}
