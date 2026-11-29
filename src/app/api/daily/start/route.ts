import { handler, json, limit, requireApiCharacter } from "@/lib/server/api";
import { startRun } from "@/lib/server/run";
import { dayKeyFor } from "@/lib/time/day";

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "daily-start", 20, 60_000, character.id);
  return json(await startRun(character, dayKeyFor()));
});
