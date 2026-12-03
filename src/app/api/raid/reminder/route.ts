import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { raidReminder } from "@/lib/server/raid";

/** Both raids at a glance, for the daily "go raid!" pop-up. */
export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  // end-to-end tests drive pages with clicks: no surprise pop-up over them
  if (process.env.E2E === "1") return json({ dayKey: "", daily: null, weekly: null });
  return json(await raidReminder(character));
});
