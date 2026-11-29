import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { inventory } from "@/lib/server/items";

export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json(await inventory(character));
});
