import { z } from "zod";
import { handler, json, parseBody, requireApiCharacter } from "@/lib/server/api";
import { townRide } from "@/lib/server/town";

const body = z.object({ vehicle: z.string().max(40).nullable() });

/** Get on (or off) one of your vehicles. */
export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  const { vehicle } = await parseBody(req, body);
  return json(await townRide(character, vehicle));
});
