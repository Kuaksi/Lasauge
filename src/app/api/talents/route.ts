import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { spendPoint, talentState } from "@/lib/server/talents";

export const GET = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  return json(talentState(character));
});

const body = z.object({ nodeId: z.string().min(1).max(40) });

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "talents", 120, 60_000, character.id);
  const { nodeId } = await parseBody(req, body);
  return json(await spendPoint(character, nodeId));
});
