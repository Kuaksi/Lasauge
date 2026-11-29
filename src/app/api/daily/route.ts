import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { getQuestState } from "@/lib/server/run";
import { dayKeyFor } from "@/lib/time/day";

export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json(await getQuestState(character, dayKeyFor()));
});
