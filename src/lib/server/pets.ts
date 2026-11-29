import "server-only";
import { DUPLICATE_PET_ESSENCE, PETS, PET_BY_ID, PET_POWER, type PetDef } from "@/lib/game/pets";
import type { Character } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { db } from "./db";

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

export interface PetDrop { id: string; name: string; sprite: string; rarity: PetDef["rarity"]; isNew: boolean; essence: number }

/** Give a hatched pet to a character (duplicates become Essence). Auto-equips the first pet. */
export async function grantPet(tx: Tx, characterId: string, pet: PetDef, source: string): Promise<PetDrop> {
  const owned = await tx.characterPet.findUnique({ where: { characterId_petId: { characterId, petId: pet.id } } });
  if (owned) {
    const essence = DUPLICATE_PET_ESSENCE[pet.rarity];
    await tx.character.update({ where: { id: characterId }, data: { essence: { increment: essence } } });
    return { id: pet.id, name: pet.name, sprite: pet.sprite, rarity: pet.rarity, isNew: false, essence };
  }
  await tx.characterPet.create({ data: { characterId, petId: pet.id, source } });
  await tx.character.updateMany({ where: { id: characterId, activePetId: null }, data: { activePetId: pet.id } });
  return { id: pet.id, name: pet.name, sprite: pet.sprite, rarity: pet.rarity, isNew: true, essence: 0 };
}

export async function petCollection(character: Character) {
  const owned = await db.characterPet.findMany({ where: { characterId: character.id } });
  const have = new Map(owned.map((o) => [o.petId, o]));
  return {
    activePetId: character.activePetId,
    pets: PETS.map((p) => ({ ...p, owned: have.has(p.id), obtainedAt: have.get(p.id)?.obtainedAt ?? null, power: PET_POWER[p.rarity] })),
  };
}

export async function setActivePet(character: Character, petId: string | null) {
  if (petId) {
    if (!PET_BY_ID[petId]) throw new HttpError(404, "No such pet.");
    const owned = await db.characterPet.findUnique({ where: { characterId_petId: { characterId: character.id, petId } } });
    if (!owned) throw new HttpError(403, "You haven't hatched that pet yet.");
  }
  await db.character.update({ where: { id: character.id }, data: { activePetId: petId } });
}
