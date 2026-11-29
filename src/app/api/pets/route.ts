import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { petCollection, setActivePet } from "@/lib/server/pets";

export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json(await petCollection(character));
});

const body = z.object({ petId: z.string().max(40).nullable() });

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "pets", 60, 60_000, character.id);
  const { petId } = await parseBody(req, body);
  await setActivePet(character, petId);
  return json({ ok: true });
});
