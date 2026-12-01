import { z } from "zod";
import { HttpError, handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { db } from "@/lib/server/db";

const body = z.object({ title: z.string().max(64).nullable() });

/** POST { title } — show one of your earned titles next to your name (null = none). */
export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "title", 20, 60_000, character.id);
  const { title } = await parseBody(req, body);
  if (title !== null && !character.titles.includes(title)) throw new HttpError(403, "You haven't earned that title.");
  await db.character.update({ where: { id: character.id }, data: { activeTitle: title } });
  return json({ activeTitle: title });
});
