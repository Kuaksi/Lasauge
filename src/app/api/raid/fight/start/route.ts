import { handler, json, limit, requireApiCharacter } from "@/lib/server/api";
import { whichRaid } from "@/lib/server/raid-which";
import { startRaidFight } from "@/lib/server/raid";

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "raid-start", 20, 60_000, character.id);
  return json(await startRaidFight(character, new Date(), whichRaid(req)));
});
