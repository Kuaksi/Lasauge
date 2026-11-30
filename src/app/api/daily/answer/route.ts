import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { submitAnswer } from "@/lib/server/run";
import { dayKeyFor } from "@/lib/time/day";

const body = z.object({
  index: z.number().int().min(0).max(19),
  answer: z.string().max(200),
  /** true = lock in this answer even if wrong (time ran out / Skip) */
  final: z.boolean().optional(),
});

export const POST = handler(async (req) => {
  const now = new Date();
  const { character } = await requireApiCharacter(req);
  await limit(req, "daily-answer", 150, 60_000, character.id);
  const { index, answer, final } = await parseBody(req, body);
  return json(await submitAnswer(character, dayKeyFor(now), index, answer, now, final ?? false));
});
