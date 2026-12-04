import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { raidState } from "@/lib/server/raid";

/** The raid boss: shared HP, reward, damage board, log. */
export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json(await raidState(character));
});
