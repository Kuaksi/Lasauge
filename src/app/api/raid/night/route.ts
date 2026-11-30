import { handler, json, limit, requireApiCharacter } from "@/lib/server/api";
import { createLobby, openLobbies } from "@/lib/server/live";

export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json(await openLobbies(character));
});

/** Open a Live Raid Night lobby. */
export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "raid-night", 10, 60_000, character.id);
  return json(await createLobby(character), { status: 201 });
});
