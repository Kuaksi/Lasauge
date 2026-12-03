import { handler, json, limit, requireApiCharacter } from "@/lib/server/api";
import { whichRaid } from "@/lib/server/raid-which";
import { castSupport } from "@/lib/server/raid";

/** Cast your class's raid support skill (helps everyone for 2 hours). */
export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "raid-support", 10, 60_000, character.id);
  return json(await castSupport(character, new Date(), whichRaid(req)));
});
