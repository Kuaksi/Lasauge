import { z } from "zod";
import { appearanceSchema, parseAppearance } from "@/lib/character/appearance";
import { RACES, RACE_IDS } from "@/lib/character/races";
import { db } from "@/lib/server/db";
import { CLASS_IDS } from "@/lib/character/classes";
import { validateName } from "@/lib/character/names";
import { HttpError, handler, json, limit, parseBody, requireApiCharacter, requireApiUser } from "@/lib/server/api";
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
  const problem = validateName(input.name);
  if (problem) throw new HttpError(400, problem);
  if (await isNameTaken(input.name)) throw new HttpError(409, "That name is taken.");
  const character = await createCharacter(user.id, { name: input.name, cls: input.cls as (typeof CLASS_IDS)[number], appearance: input.appearance });
  return json({ id: character.id, name: character.name }, { status: 201 });
});

/** Change race (keeps the look; skin tone snaps to one the new race allows). */
export const PATCH = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "change-race", 20, 60_000, character.id);
  const { race } = await parseBody(req, z.object({ race: z.enum(RACE_IDS) }));
  const look = parseAppearance(character.appearance);
  const tones = RACES[race].skinTones;
  const appearance = { ...look, race, skinTone: tones.includes(look.skinTone) ? look.skinTone : tones[0] };
  await db.character.update({ where: { id: character.id }, data: { appearance } });
  return json({ appearance });
});
