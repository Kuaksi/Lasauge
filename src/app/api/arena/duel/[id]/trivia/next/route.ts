import { handler, json, limit, requireApiCharacter } from "@/lib/server/api";
import { nextDuelQuestion } from "@/lib/server/arena";

export const POST = handler(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "arena-trivia", 120, 60_000, character.id);
  return json(await nextDuelQuestion(character, (await ctx.params).id));
});
