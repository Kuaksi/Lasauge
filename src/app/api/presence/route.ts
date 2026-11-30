import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { heartbeat } from "@/lib/server/live";

/** Heartbeat: marks you online; returns live-duel invites and open raid lobbies. */
export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json(await heartbeat(character));
});
