import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { followPet, wardrobe, wearCosmetic } from "@/lib/server/cosmetics";

export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json(await wardrobe(character));
});

const body = z.discriminatedUnion("action", [
  /** wear a cosmetic (id), or take off whatever is in a slot (slot) */
  z.object({ action: z.literal("wear"), id: z.string().max(60).nullish(), slot: z.string().max(20).optional() }),
  /** the pet that follows you (null = none) */
  z.object({ action: z.literal("pet"), petId: z.string().max(40).nullable() }),
]);

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "wardrobe", 120, 60_000, character.id);
  const input = await parseBody(req, body);
  if (input.action === "wear") await wearCosmetic(character, { id: input.id, slot: input.slot });
  else await followPet(character, input.petId);
  return json(await wardrobe({ ...character, party: input.action === "pet" ? (input.petId ? [input.petId] : []) : character.party }));
});
