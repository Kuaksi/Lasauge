import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { nightState } from "@/lib/server/live";

export const GET = handler(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { character } = await requireApiCharacter(req);
  return json(await nightState(character, (await ctx.params).id));
});
