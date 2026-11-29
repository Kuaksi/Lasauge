import { z } from "zod";
import { handler, json, parseQuery, requireAdmin } from "@/lib/server/api";
import { adminQuestionSearch } from "@/lib/server/social";

const query = z.object({ q: z.string().max(100).default("") });

export const GET = handler(async (req) => {
  await requireAdmin(req);
  const { q } = parseQuery(req, query);
  return json(await adminQuestionSearch(q));
});
