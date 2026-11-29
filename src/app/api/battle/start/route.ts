import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { startBattle } from "@/lib/server/battle";

const body = z.object({ stageId: z.number().int().min(1).max(50) });

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "battle-start", 30, 60_000, character.id);
  const { stageId } = await parseBody(req, body);
  return json(await startBattle(character, stageId));
});
