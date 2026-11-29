import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { heroSummary } from "@/lib/server/character";

export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json(await heroSummary(character));
});
