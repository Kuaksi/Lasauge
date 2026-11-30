import { handler, json, limit, requireApiCharacter } from "@/lib/server/api";
import { startBonus } from "@/lib/server/bonus";
import { dayKeyFor } from "@/lib/time/day";

/** Spend Essence on a bonus question. */
export const POST = handler(async (req) => {
  const now = new Date();
  const { character } = await requireApiCharacter(req);
  await limit(req, "bonus-start", 30, 60_000, character.id);
  return json(await startBonus(character, dayKeyFor(now), now));
});
