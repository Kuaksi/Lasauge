import { z } from "zod";
import { HttpError, handler, json, parseQuery, requireApiCharacter } from "@/lib/server/api";
import { runResults } from "@/lib/server/run";
import { dayKeyFor } from "@/lib/time/day";

const query = z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });

export const GET = handler(async (req) => {
  const { user, character } = await requireApiCharacter(req);
  const { day } = parseQuery(req, query);
  const results = await runResults(character, day ?? dayKeyFor(), {
    emailVerified: user.emailVerified,
    appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  });
  if (!results) throw new HttpError(404, "No finished run for that day.");
  return json(results);
});
