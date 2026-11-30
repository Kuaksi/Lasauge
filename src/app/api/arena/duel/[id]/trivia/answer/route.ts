import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { answerDuelQuestion } from "@/lib/server/arena";

const body = z.object({ index: z.number().int().min(0).max(20), text: z.string().max(200), giveUp: z.boolean().default(false) });

export const POST = handler(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "arena-trivia", 120, 60_000, character.id);
  const { index, text, giveUp } = await parseBody(req, body);
  return json(await answerDuelQuestion(character, (await ctx.params).id, index, text, giveUp));
});
