import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { buyCosmetic } from "@/lib/server/shop";

const body = z.object({ id: z.string().max(60), currency: z.enum(["gold", "essence"]) });

/** Buy one shop piece with gold or Essence. */
export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "shop-buy", 20, 60_000, character.id);
  const { id, currency } = await parseBody(req, body);
  return json(await buyCosmetic(character, id, currency));
});
