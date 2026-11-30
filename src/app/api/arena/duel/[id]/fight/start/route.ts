import { handler, json, limit, requireApiCharacter } from "@/lib/server/api";
import { startDuelFight } from "@/lib/server/arena";

export const POST = handler(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "arena-fight", 30, 60_000, character.id);
  return json(await startDuelFight(character, (await ctx.params).id));
});
