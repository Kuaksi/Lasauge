import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { challenge } from "@/lib/server/arena";

const body = z.object({ opponentId: z.string().min(1).max(64), mode: z.enum(["hero", "trivia"]), fair: z.boolean().default(false), wager: z.number().int().min(0).max(100000).default(0) });

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "arena-challenge", 20, 60_000, character.id);
  return json(await challenge(character, await parseBody(req, body)), { status: 201 });
});
