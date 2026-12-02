import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { townLeave } from "@/lib/server/town";

/** I left the town (sent with sendBeacon when the town closes). */
export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await townLeave(character);
  return json({ ok: true });
});
