import { z } from "zod";
import { HttpError, handler, json, parseQuery } from "@/lib/server/api";
import { dailyRecap } from "@/lib/server/social";
import { addDays, dayKeyFor } from "@/lib/time/day";

const query = z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });

export const GET = handler(async (req) => {
  const { day } = parseQuery(req, query);
  const recap = await dailyRecap(day ?? addDays(dayKeyFor(), -1));
  if (!recap) throw new HttpError(404, "No quest was played that day.");
  return json(recap);
});
