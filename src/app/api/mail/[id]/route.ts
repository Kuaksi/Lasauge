import { z } from "zod";
import { handler, json, limit, parseBody, requireApiCharacter } from "@/lib/server/api";
import { claimMail, readMail } from "@/lib/server/mail";

const body = z.object({ action: z.enum(["read", "claim"]), set: z.string().max(64).optional() });

/** POST { action: "read" | "claim" } on one letter. */
export const POST = handler(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "mail", 30, 60_000, character.id);
  const { id } = await ctx.params;
  const { action, set } = await parseBody(req, body);
  if (action === "read") {
    await readMail(character, id);
    return json({ ok: true });
  }
  return json(await claimMail(character, id, set));
});
