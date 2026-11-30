import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { duelState } from "@/lib/server/arena";

export const GET = handler(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { character } = await requireApiCharacter(req);
  return json(await duelState(character, (await ctx.params).id));
});
