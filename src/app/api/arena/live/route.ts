import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { inviteLive } from "@/lib/server/live";

/** Invite an online player to a live trivia duel. */
export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "arena-live", 20, 60_000, character.id);
  const { opponentId } = await parseBody(req, z.object({ opponentId: z.string().min(1).max(64) }));
  return json(await inviteLive(character, opponentId), { status: 201 });
});
