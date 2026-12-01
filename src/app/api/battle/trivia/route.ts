import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { triviaAnswer, triviaQuestion } from "@/lib/server/battle";

const ask = z.object({ attemptId: z.string().min(1).max(64) });
const answer = z.object({ attemptId: z.string().min(1).max(64), answer: z.string().max(120) });

/** POST { attemptId } → a question for a Trivia Strike; POST { attemptId, answer } → graded strike. */
export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "battle-trivia", 30, 60_000, character.id);
  const raw = (await req.clone().json().catch(() => ({}))) as { answer?: unknown };
  if (typeof raw.answer === "string") {
    const b = await parseBody(req, answer);
    return json(await triviaAnswer(character, b.attemptId, b.answer));
  }
  const b = await parseBody(req, ask);
  return json(await triviaQuestion(character, b.attemptId));
});
