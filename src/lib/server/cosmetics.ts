import "server-only";
import { SLOTS, type Slot } from "@/lib/game/config";
import { fromDbClass, CLASSES } from "@/lib/character/classes";
import { COSMETIC_SETS, DAILY_REWARD_COSMETICS, LASAUGE_BY_ID, SET_OF, STARTER_COSMETICS, cosmeticClassLock, MYTHIC_COSMETICS } from "@/lib/gear/uniques";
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
 * Version 2:
 *  4. weapons and off-hands of another class come off,
 *  5. the Dec 3 make-good: everyone who finished that day's quest gets the V-Fin Gundam Helmet (the letter
 *     was only sent when they loaded a page after finishing, so some never got it).
 * Version 3:
 *  6. every hero owns every gift set (the old "pick one set" letter goes away).
 */
export const SIMPLE_VERSION = 3;
export const HELMET_MAKE_GOOD_DAY = "2026-12-03";
export async function ensureSimple(c: Character): Promise<Character> {
  if (c.simpleVersion >= SIMPLE_VERSION) return c;
  return db.$transaction(async (tx) => {
    // pages and API calls convert at the same time on a hero's first visit: one at a time per hero
    await tx.$queryRaw`SELECT id FROM "Character" WHERE id = ${c.id} FOR UPDATE`;
    const fresh = await tx.character.findUniqueOrThrow({ where: { id: c.id } });
    if (fresh.simpleVersion >= SIMPLE_VERSION) return fresh;
    if (fresh.simpleVersion < 1) await convertV1(tx, c);
    await takeOffOtherClassGear(tx, fresh);
    const played = await tx.run.findFirst({ where: { characterId: c.id, dayKey: HELMET_MAKE_GOOD_DAY, finishedAt: { not: null } }, select: { id: true } });
    if (played) await grantCosmetic(tx, c.id, "gundam-helmet", "raid-quest-gift-2026-12-03");
    await grantStarterCosmetics(tx, c.id);
    await tx.mail.deleteMany({ where: { characterId: c.id, key: "gift-choose-a-set", claimedAt: null } });
    return tx.character.update({ where: { id: c.id }, data: { simpleVersion: SIMPLE_VERSION } });
  });
}

/** Every hero owns all the Mythic one-of-a-kinds and every gift set. */
export async function grantStarterCosmetics(tx: Client, characterId: string) {
  const have = new Set((await tx.item.findMany({ where: { characterId, tier: "lasauge" }, select: { baseType: true } })).map((i) => i.baseType));
  const missing = STARTER_COSMETICS.filter((u) => !have.has(u.id));
  if (missing.length)
    await tx.item.createMany({
      data: missing.map((u) => ({ characterId, slot: u.slot, tier: "lasauge", baseType: u.id, name: u.name, itemLevel: 1, stats: {}, source: "simple-starter" })),
    });
}

/** Weapons and off-hands that belong to another class come off (after a class change, or old conversions). */
export async function takeOffOtherClassGear(tx: Client, c: Pick<Character, "id" | "class">) {
  const cls = fromDbClass(c.class);
  const worn = await tx.item.findMany({ where: { characterId: c.id, equipped: true, tier: "lasauge" }, select: { id: true, baseType: true } });
  const off = worn.filter((i) => { const lock = cosmeticClassLock(i.baseType); return lock && lock !== cls; }).map((i) => i.id);
  if (off.length) await tx.item.updateMany({ where: { id: { in: off } }, data: { equipped: false } });
}

async function convertV1(tx: Tx, c: Pick<Character, "id">) {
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
}

/** The wardrobe: every cosmetic the hero owns, by slot, and what's worn. */
export async function wardrobe(c: Character) {
  const items = await db.item.findMany({ where: { characterId: c.id, tier: "lasauge" }, orderBy: { createdAt: "asc" }, select: { baseType: true, slot: true, equipped: true } });
  const pieces = items
    .filter((i) => LASAUGE_BY_ID[i.baseType])
    .map((i) => {
      const d = LASAUGE_BY_ID[i.baseType] as (typeof LASAUGE_BY_ID)[string] & { set?: string };
      return { id: d.id, name: d.name, slot: d.slot as Slot, lore: d.lore, set: SET_OF[d.id] ?? null, mythic: true, locked: cosmeticClassLock(d.id), equipped: i.equipped };
    });
  const owned = new Set(pieces.map((p) => p.id));
  // every set, with the pieces still to collect (hidden for collections you can't complete)
  const sets = COSMETIC_SETS.map((set) => ({
    name: set.name,
    how: set.how,
    outfit: set.outfit,
    pieces: set.ids
      .filter((id) => set.outfit || owned.has(id))
      .map((id) => ({ id, name: LASAUGE_BY_ID[id].name, slot: LASAUGE_BY_ID[id].slot as Slot, owned: owned.has(id), locked: cosmeticClassLock(id) })),
  })).filter((set) => set.pieces.length > 0);
  const pets = await db.characterPet.findMany({ where: { characterId: c.id }, orderBy: { obtainedAt: "asc" } });
  const following = Array.isArray(c.party) && (c.party as string[]).length ? parsePartyEntry((c.party as string[])[0]).id : null;
  return {
    pieces,
    sets,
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
      const lock = cosmeticClassLock(it.baseType);
      if (lock && lock !== fromDbClass(c.class)) throw new HttpError(400, `Only ${CLASSES[lock].name}s can use that.`);
      await tx.item.updateMany({ where: { characterId: c.id, slot: it.slot, equipped: true }, data: { equipped: false } });
      await tx.item.update({ where: { id: it.id }, data: { equipped: true } });
    } else {
      if (!input.slot || !(SLOTS as readonly string[]).includes(input.slot)) throw new HttpError(400, "Pick a slot.");
      await tx.item.updateMany({ where: { characterId: c.id, slot: input.slot, equipped: true }, data: { equipped: false } });
    }
  });
}

/** Put on every piece of a set you own that fits your class (one per slot). */
export async function wearSet(c: Character, name: string) {
  const set = COSMETIC_SETS.find((s) => s.name === name && s.outfit);
  if (!set) throw new HttpError(404, "No such set.");
  const cls = fromDbClass(c.class);
  await db.$transaction(async (tx) => {
    const items = await tx.item.findMany({ where: { characterId: c.id, tier: "lasauge", baseType: { in: set.ids } } });
    const bySlot = new Map<string, string>();
    for (const it of items) {
      const lock = cosmeticClassLock(it.baseType);
      if (lock && lock !== cls) continue;
      if (!bySlot.has(it.slot)) bySlot.set(it.slot, it.id);
    }
    if (!bySlot.size) throw new HttpError(400, "You don't have any piece of that set yet.");
    await tx.item.updateMany({ where: { characterId: c.id, equipped: true, slot: { in: [...bySlot.keys()] } }, data: { equipped: false } });
    await tx.item.updateMany({ where: { id: { in: [...bySlot.values()] } }, data: { equipped: true } });
  });
}

/** Take every cosmetic off. */
export async function undress(c: Character) {
  await db.item.updateMany({ where: { characterId: c.id, equipped: true }, data: { equipped: false } });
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
