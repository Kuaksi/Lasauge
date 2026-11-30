import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { petCollection, setParty } from "@/lib/server/pets";

export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json(await petCollection(character));
});

const body = z.object({ party: z.array(z.string().max(40)).max(3) });

/** Choose which captured pets come along to fights. */
export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "pets", 60, 60_000, character.id);
  const { party } = await parseBody(req, body);
  return json(await setParty(character, party));
});
