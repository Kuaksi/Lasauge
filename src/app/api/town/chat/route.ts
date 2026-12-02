import { z } from "zod";
import { TOWN_CHAT } from "@/lib/town/vehicles";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { townSay } from "@/lib/server/town";

const body = z.object({ text: z.string().min(1).max(TOWN_CHAT.maxLength * 2) });

/** Say something in the town chat. */
export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "town-chat", 6, 15_000, character.id);
  const { text } = await parseBody(req, body);
  return json({ message: await townSay(character, text) });
});
