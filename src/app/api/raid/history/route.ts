import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { raidHistory } from "@/lib/server/raid";

export const GET = handler(async (req) => {
  await requireApiCharacter(req);
  return json(await raidHistory());
});
