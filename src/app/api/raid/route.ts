import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { raidState } from "@/lib/server/raid";

/** This week's raid: boss, shared HP, phase, buffs, damage meter, log. */
export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json(await raidState(character));
});
