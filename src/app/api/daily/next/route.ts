import { handler, json, limit, requireApiCharacter } from "@/lib/server/api";
import { serveNext } from "@/lib/server/run";
import { dayKeyFor } from "@/lib/time/day";

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "daily-next", 30, 60_000, character.id);
  return json(await serveNext(character, dayKeyFor()));
});
