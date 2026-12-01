import "server-only";
import { fromDbClass } from "@/lib/character/classes";
import { partyPets } from "@/lib/combat/profile";
import { MAX_PETS, PETS, PET_BY_ID, gradeRank, isPetGrade, partyEntry, petPower, rollPetGrade, type PetDef, type PetGrade } from "@/lib/game/pets";
import type { Character } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { db } from "./db";

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

export interface PetDrop { id: string; name: string; sprite: string; rarity: PetDef["rarity"]; isNew: boolean; essence: number; grade: PetGrade; upgraded: boolean }

/**
 * A defeated monster joins the hero's collection with a rolled grade (and the party if there's room). Beating one
 * you already own rolls again: a better grade upgrades it.
 */
export async function capturePet(tx: Tx, character: Pick<Character, "id" | "class" | "party">, petId: string, rand: () => number = Math.random): Promise<PetDrop | null> {
  const pet = PET_BY_ID[petId];
  if (!pet) return null;
  const grade = rollPetGrade(rand);
  const cls = fromDbClass(character.class);
  const party = partyPets(cls, character.party);
  const owned = await tx.characterPet.findUnique({ where: { characterId_petId: { characterId: character.id, petId } } });
  if (owned) {
    const had = isPetGrade(owned.grade) ? owned.grade : "normal";
    if (gradeRank(grade) <= gradeRank(had)) return null;
    await tx.characterPet.update({ where: { characterId_petId: { characterId: character.id, petId } }, data: { grade } });
    if (party.some((p) => p.id === petId))
      await tx.character.update({ where: { id: character.id }, data: { party: party.map((p) => partyEntry(p.id, p.id === petId ? grade : p.grade)) } });
    return { id: pet.id, name: pet.name, sprite: pet.sprite, rarity: pet.rarity, isNew: false, essence: 0, grade, upgraded: true };
  }
  await tx.characterPet.create({ data: { characterId: character.id, petId, source: "capture", grade } });
  const max = MAX_PETS - (cls === "hunter" ? 1 : 0);
  if (party.length < max) await tx.character.update({ where: { id: character.id }, data: { party: [...party.map((p) => partyEntry(p.id, p.grade)), partyEntry(petId, grade)] } });
  return { id: pet.id, name: pet.name, sprite: pet.sprite, rarity: pet.rarity, isNew: true, essence: 0, grade, upgraded: false };
}

export async function petCollection(character: Character) {
  const owned = await db.characterPet.findMany({ where: { characterId: character.id } });
  const have = new Map(owned.map((o) => [o.petId, o]));
  const cls = fromDbClass(character.class);
  return {
    party: partyPets(cls, character.party).map((p) => p.id),
    max: MAX_PETS - (cls === "hunter" ? 1 : 0),
    pets: PETS.map((p) => {
      const o = have.get(p.id);
      const grade: PetGrade = o && isPetGrade(o.grade) ? o.grade : "normal";
      return { ...p, owned: !!o, obtainedAt: o?.obtainedAt ?? null, grade, power: petPower(p, grade) };
    }),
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
  const grades = new Map(owned.map((o) => [o.petId, isPetGrade(o.grade) ? o.grade : ("normal" as PetGrade)]));
  const party = unique.map((id) => partyEntry(id, grades.get(id) ?? "normal"));
  await db.character.update({ where: { id: character.id }, data: { party } });
  return petCollection({ ...character, party });
}
