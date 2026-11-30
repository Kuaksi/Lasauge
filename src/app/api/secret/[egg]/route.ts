import { fromDbClass } from "@/lib/character/classes";
import { SECRETS, SECRET_IDS, type SecretId } from "@/lib/game/secrets";
import { HttpError, handler, json, limit, requireApiCharacter } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { createDrop } from "@/lib/server/drops";
import { itemView } from "@/lib/server/run";

/**
 * Hidden: clicking one of the five secret objects in town or a location gives that LASAUGE! item —
 * once per hero per item (even with double clicks).
 */
export const POST = handler(async (req, ctx: { params: Promise<{ egg: string }> }) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "secret", 20, 60_000, character.id);
  const egg = (await ctx.params).egg as SecretId;
  if (!SECRET_IDS.includes(egg)) throw new HttpError(404, "Nothing here.");
  const cls = fromDbClass(character.class);
  const source = `secret-${egg}`;
  const item = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${character.id}:${source}`}))`;
    const had = await tx.item.findFirst({ where: { characterId: character.id, source } });
    if (had) return null;
    return createDrop(tx, { characterId: character.id, cls, slot: "helmet", tier: "lasauge", itemLevel: character.level, source, lasaugeId: SECRETS[egg].item });
  });
  return json({ item: item ? itemView(item, cls) : null });
});
