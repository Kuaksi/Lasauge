import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { arenaLobby } from "@/lib/server/arena";

/** Players, ratings, head-to-head records and my duels. */
export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json(await arenaLobby(character));
});
