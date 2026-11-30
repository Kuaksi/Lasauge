import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { bonusState } from "@/lib/server/bonus";
import { dayKeyFor } from "@/lib/time/day";

/** Bonus question status: price, how many today, and the open question (if any). */
export const GET = handler(async (req) => {
  const now = new Date();
  const { character } = await requireApiCharacter(req);
  return json(await bonusState(character, dayKeyFor(now), now));
});
