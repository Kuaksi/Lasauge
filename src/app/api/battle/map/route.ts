import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { battleMap } from "@/lib/server/battle";

export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json(await battleMap(character));
});
