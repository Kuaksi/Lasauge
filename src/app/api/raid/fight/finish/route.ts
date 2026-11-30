import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { finishRaidFight } from "@/lib/server/raid";

const action = z.enum(["attack", "s0", "s1", "s2", "s3", "defend", "potion"]);
const body = z.object({ fightId: z.string().min(1).max(64), inputs: z.array(action).max(40) });

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "raid-finish", 30, 60_000, character.id);
  const { fightId, inputs } = await parseBody(req, body);
  return json(await finishRaidFight(character, fightId, inputs));
});
