import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { finishBattle } from "@/lib/server/battle";

const action = z.union([z.enum(["s0", "s1", "s2", "s3", "potion"]), z.string().regex(/^m:(-1|0|1),(-1|0|1)$/)]);
const body = z.object({
  attemptId: z.string().min(1).max(64),
  inputs: z.array(z.tuple([z.number().int().min(0).max(1800), action])).max(4000),
});

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "battle-finish", 30, 60_000, character.id);
  const { attemptId, inputs } = await parseBody(req, body);
  return json(await finishBattle(character, attemptId, inputs as never));
});
