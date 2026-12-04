import { takeOffOtherClassGear } from "@/lib/server/cosmetics";
import { z } from "zod";
import { appearanceSchema, parseAppearance } from "@/lib/character/appearance";
import { isNameAccount } from "@/lib/auth/name-login";
import { CLASS_IDS, toDbClass, type ClassId } from "@/lib/character/classes";
import { RACES } from "@/lib/character/races";
import { validateName } from "@/lib/character/names";
import { HttpError, handler, json, limit, parseBody, requireApiCharacter, requireApiUser } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { createCharacter, isNameTaken } from "@/lib/server/character";

const body = z.object({
  name: z.string().max(64),
  cls: z.enum(CLASS_IDS as [string, ...string[]]),
  appearance: appearanceSchema,
});

export const POST = handler(async (req) => {
  const user = await requireApiUser(req);
  await limit(req, "create-character", 10, 60_000, user.id);
  const input = await parseBody(req, body);
  // name-login accounts: the hero is always named after the login name
  if (isNameAccount(user.email)) input.name = user.name;
  if (RACES[input.appearance.race]?.hidden) throw new HttpError(400, "That race isn't available.");
  const problem = validateName(input.name);
  if (problem) throw new HttpError(400, problem);
  if (await isNameTaken(input.name)) throw new HttpError(409, "That name is taken.");
  const character = await createCharacter(user.id, { name: input.name, cls: input.cls as (typeof CLASS_IDS)[number], appearance: input.appearance });
  return json({ id: character.id, name: character.name }, { status: 201 });
});

const lookBody = z.object({
  cls: z.enum(CLASS_IDS as [string, ...string[]]),
  appearance: appearanceSchema,
});

/** Change your class, race and appearance (any time — they're only looks). */
export const PATCH = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "edit-look", 20, 60_000, character.id);
  const input = await parseBody(req, lookBody);
  const keepsRace = parseAppearance(character.appearance).race === input.appearance.race;
  if (RACES[input.appearance.race]?.hidden && !keepsRace) throw new HttpError(400, "That race isn't available.");
  await db.$transaction(async (tx) => {
    const updated = await tx.character.update({ where: { id: character.id }, data: { class: toDbClass(input.cls as ClassId), appearance: input.appearance } });
    // a new class can't keep the old class's weapon
    await takeOffOtherClassGear(tx, updated);
  });
  return json({ ok: true });
});
