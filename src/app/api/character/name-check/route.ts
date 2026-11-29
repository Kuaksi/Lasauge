import { z } from "zod";
import { validateName } from "@/lib/character/names";
import { handler, json, limit, parseQuery, requireApiUser } from "@/lib/server/api";
import { isNameTaken } from "@/lib/server/character";

const query = z.object({ name: z.string().max(64) });

export const GET = handler(async (req) => {
  const user = await requireApiUser(req);
  await limit(req, "name-check", 60, 60_000, user.id);
  const { name } = parseQuery(req, query);
  const problem = validateName(name);
  if (problem) return json({ available: false, reason: problem });
  if (await isNameTaken(name)) return json({ available: false, reason: "That name is taken." });
  return json({ available: true, reason: null });
});
