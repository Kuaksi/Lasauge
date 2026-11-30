import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { nightAct } from "@/lib/server/live";

const action = z.enum(["attack", "s0", "s1", "s2", "s3", "defend", "potion"]);

export const POST = handler(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "raid-night-act", 120, 60_000, character.id);
  const { action: a } = await parseBody(req, z.object({ action }));
  return json(await nightAct(character, (await ctx.params).id, a));
});
