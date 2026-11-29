import { HttpError, handler, json } from "@/lib/server/api";
import { publicProfile } from "@/lib/server/social";

export const GET = handler(async (_req, ctx: { params: Promise<{ name: string }> }) => {
  const { name } = await ctx.params;
  const p = await publicProfile(decodeURIComponent(name));
  if (!p) throw new HttpError(404, "No hero by that name.");
  return json(p);
});
