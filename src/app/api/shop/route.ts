import { handler, json, requireApiCharacter } from "@/lib/server/api";
import { shopCatalog } from "@/lib/server/shop";

/** What's for sale, what you own, and your gold / Essence. */
export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json(await shopCatalog(character));
});
