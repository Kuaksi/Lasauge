import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { inbox } from "@/lib/server/mail";

/** GET — your letters, newest first. */
export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json({ mail: await inbox(character) });
});
