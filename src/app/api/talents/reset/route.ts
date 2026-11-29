import { handler, json, limit, requireApiCharacter } from "@/lib/server/api";
import { resetTalents } from "@/lib/server/talents";

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "talents-reset", 10, 60_000, character.id);
  return json(await resetTalents(character));
});
