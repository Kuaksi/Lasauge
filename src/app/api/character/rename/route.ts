import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { renameHero } from "@/lib/server/rename";

const body = z.object({ name: z.string().max(64) });

/** POST { name } — rename your hero (and, for name logins, the name you log in with). Once a week. */
export const POST = handler(async (req) => {
  const { user, character } = await requireApiCharacter(req);
  await limit(req, "rename", 10, 60_000, character.id);
  const { name } = await parseBody(req, body);
  return json(await renameHero(character, user.id, name));
});
