import { z } from "zod";
import { handler, json, parseBody, requireApiCharacter } from "@/lib/server/api";
import { markCelebrated } from "@/lib/server/raid";

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  const { raidId } = await parseBody(req, z.object({ raidId: z.string().min(1).max(64) }));
  await markCelebrated(character, raidId);
  return json({ ok: true });
});
