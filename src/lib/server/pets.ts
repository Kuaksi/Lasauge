import "server-only";
import { fromDbClass } from "@/lib/character/classes";
import { partyPets } from "@/lib/combat/profile";
import { MAX_PETS, PETS, PET_BY_ID, petPower, type PetDef } from "@/lib/game/pets";
import type { Character } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { db } from "./db";

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

export interface PetDrop { id: string; name: string; sprite: string; rarity: PetDef["rarity"]; isNew: boolean; essence: number }

/** A defeated monster joins the hero's collection (first time only) and the party if there's room. */
export async function capturePet(tx: Tx, character: Pick<Character, "id" | "class" | "party">, petId: string): Promise<PetDrop | null> {
  const pet = PET_BY_ID[petId];
  if (!pet) return null;
  const owned = await tx.characterPet.findUnique({ where: { characterId_petId: { characterId: character.id, petId } } });
  if (owned) return null;
  await tx.characterPet.create({ data: { characterId: character.id, petId, source: "capture" } });
  const party = partyPets(fromDbClass(character.class), character.party).map((p) => p.id);
  const max = MAX_PETS - (fromDbClass(character.class) === "hunter" ? 1 : 0);
  if (party.length < max) await tx.character.update({ where: { id: character.id }, data: { party: [...party, petId] } });
  return { id: pet.id, name: pet.name, sprite: pet.sprite, rarity: pet.rarity, isNew: true, essence: 0 };
}

export async function petCollection(character: Character) {
  const owned = await db.characterPet.findMany({ where: { characterId: character.id } });
  const have = new Map(owned.map((o) => [o.petId, o]));
  const cls = fromDbClass(character.class);
  return {
    party: partyPets(cls, character.party).map((p) => p.id),
    max: MAX_PETS - (cls === "hunter" ? 1 : 0),
    pets: PETS.map((p) => ({ ...p, owned: have.has(p.id), obtainedAt: have.get(p.id)?.obtainedAt ?? null, power: petPower(p) })),
  };
}

export async function setParty(character: Character, ids: string[]) {
  const cls = fromDbClass(character.class);
  const max = MAX_PETS - (cls === "hunter" ? 1 : 0);
  const unique = [...new Set(ids)];
  if (unique.length > max) throw new HttpError(400, `You can bring at most ${max} pets.`);
  for (const id of unique) if (!PET_BY_ID[id]) throw new HttpError(404, "No such pet.");
  const owned = await db.characterPet.findMany({ where: { characterId: character.id, petId: { in: unique } } });
  if (owned.length !== unique.length) throw new HttpError(403, "You haven't captured that pet yet.");
  await db.character.update({ where: { id: character.id }, data: { party: unique } });
  return petCollection({ ...character, party: unique });
}
