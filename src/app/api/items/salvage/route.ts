import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { salvageItems } from "@/lib/server/items";

const body = z.object({ itemIds: z.array(z.string().min(1).max(64)).min(1).max(100) });

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "salvage", 30, 60_000, character.id);
  const { itemIds } = await parseBody(req, body);
  return json(await salvageItems(character, itemIds));
});
