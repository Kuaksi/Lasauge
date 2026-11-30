import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { answerLive } from "@/lib/server/live";

export const POST = handler(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "arena-live-answer", 120, 60_000, character.id);
  const { round, text } = await parseBody(req, z.object({ round: z.number().int().min(0).max(20), text: z.string().max(200) }));
  return json(await answerLive(character, (await ctx.params).id, round, text));
});
