import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { finishBattle } from "@/lib/server/battle";

const action = z.enum(["attack", "s0", "s1", "s2", "s3", "defend", "potion", "trivia"]);
const body = z.object({
  attemptId: z.string().min(1).max(64),
  inputs: z.array(action).max(200),
});

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "battle-finish", 30, 60_000, character.id);
  const { attemptId, inputs } = await parseBody(req, body);
  return json(await finishBattle(character, attemptId, inputs));
});
