import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { setLoadout, spendPoint, talentState } from "@/lib/server/talents";

export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json(talentState(character));
});

const body = z.union([z.object({ nodeId: z.string().min(1).max(60) }), z.object({ loadout: z.array(z.string().max(40)).max(4) })]);

/** Learn a talent node, or set the 4 battle abilities. */
export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "talents", 120, 60_000, character.id);
  const input = await parseBody(req, body);
  if ("nodeId" in input) return json(await spendPoint(character, input.nodeId));
  return json(await setLoadout(character, input.loadout));
});
