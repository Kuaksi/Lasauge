import { z } from "zod";
import { handler, json, parseBody, requireApiCharacter } from "@/lib/server/api";
import { townPulse } from "@/lib/server/town";

const body = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  look: z.enum(["front", "back", "side-left", "side-right"]).default("front"),
  moving: z.boolean().default(false),
  since: z.string().max(40).nullable().default(null),
});

/** I'm in town here; who else is around, and what's new in the chat? */
export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json(await townPulse(character, await parseBody(req, body)));
});
