import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { rematchLive } from "@/lib/server/live";

export const POST = handler(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { character } = await requireApiCharacter(req);
  return json(await rematchLive(character, (await ctx.params).id));
});
