import { z } from "zod";
import { appearanceSchema } from "@/lib/character/appearance";
import { isNameAccount } from "@/lib/auth/name-login";
import { CLASS_IDS } from "@/lib/character/classes";
import { RACES } from "@/lib/character/races";
import { validateName } from "@/lib/character/names";
import { HttpError, handler, json, limit, parseBody, requireApiUser } from "@/lib/server/api";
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
