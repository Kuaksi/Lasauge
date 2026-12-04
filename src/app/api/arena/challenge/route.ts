import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { challenge } from "@/lib/server/arena";

/** Trivia duels only; `mode: "hero"` is rejected with a friendly message (old clients may still send it). */
const body = z.object({ opponentId: z.string().min(1).max(64), mode: z.enum(["hero", "trivia"]).default("trivia") });

export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "arena-challenge", 20, 60_000, character.id);
  return json(await challenge(character, await parseBody(req, body)), { status: 201 });
});
