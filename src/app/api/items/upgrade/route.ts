import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { upgradeItem } from "@/lib/server/items";

const body = z.object({ itemId: z.string().min(1).max(64) });

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "upgrade", 60, 60_000, character.id);
  const { itemId } = await parseBody(req, body);
  return json(await upgradeItem(character, itemId));
});
