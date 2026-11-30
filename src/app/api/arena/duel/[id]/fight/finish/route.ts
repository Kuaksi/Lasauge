import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { finishDuelFight } from "@/lib/server/arena";

const action = z.enum(["attack", "s0", "s1", "s2", "s3", "defend", "potion"]);

export const POST = handler(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "arena-fight", 30, 60_000, character.id);
  const { inputs } = await parseBody(req, z.object({ inputs: z.array(action).max(80) }));
  return json(await finishDuelFight(character, (await ctx.params).id, inputs));
});
