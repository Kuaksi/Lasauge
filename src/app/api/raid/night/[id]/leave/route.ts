import { handler, json, limit, requireApiCharacter } from "@/lib/server/api";
import { leaveLobby } from "@/lib/server/live";

export const POST = handler(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "raid-night", 30, 60_000, character.id);
  return json(await leaveLobby(character, (await ctx.params).id));
});
