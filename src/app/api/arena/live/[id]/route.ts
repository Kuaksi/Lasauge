import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { liveTriviaState } from "@/lib/server/live";

export const GET = handler(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { character } = await requireApiCharacter(req);
  return json(await liveTriviaState(character, (await ctx.params).id));
});
