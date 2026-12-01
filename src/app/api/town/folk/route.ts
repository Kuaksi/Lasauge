import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { townFolk } from "@/lib/server/social";

/** The leaderboard's top 10, to walk around town. */
export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json({ folk: await townFolk(character.id) });
});
