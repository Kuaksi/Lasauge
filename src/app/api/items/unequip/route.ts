import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { unequipItem } from "@/lib/server/items";

const body = z.object({ itemId: z.string().min(1).max(64) });

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "equip", 60, 60_000, character.id);
  const { itemId } = await parseBody(req, body);
  await unequipItem(character, itemId);
  return json({ ok: true });
});
