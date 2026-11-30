import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { respond } from "@/lib/server/arena";

export const POST = handler(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "arena-respond", 30, 60_000, character.id);
  const { accept } = await parseBody(req, z.object({ accept: z.boolean() }));
  return json(await respond(character, (await ctx.params).id, accept));
});
