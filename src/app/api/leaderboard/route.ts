import { z } from "zod";
import { auth } from "@/lib/auth/auth";
import { handler, json, parseQuery } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { BOARD_KINDS, leaderboard, type BoardKind } from "@/lib/server/social";

const query = z.object({ kind: z.enum(BOARD_KINDS as [string, ...string[]]).default("today") });

export const GET = handler(async (req) => {
  const { kind } = parseQuery(req, query);
  const session = await auth.api.getSession({ headers: req.headers });
  const me = session ? await db.character.findUnique({ where: { userId: session.user.id }, select: { id: true } }) : null;
  return json(await leaderboard(kind as BoardKind, me?.id ?? null));
});
