import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { answerBonus } from "@/lib/server/bonus";
import { dayKeyFor } from "@/lib/time/day";

const body = z.object({ index: z.number().int().min(0).max(999), answer: z.string().max(200), final: z.boolean().optional() });

export const POST = handler(async (req) => {
  const now = new Date();
  const { character } = await requireApiCharacter(req);
  await limit(req, "bonus-answer", 150, 60_000, character.id);
  const { index, answer, final } = await parseBody(req, body);
  return json(await answerBonus(character, dayKeyFor(now), index, answer, now, final ?? false));
});
