import { fromDbClass } from "@/lib/character/classes";
import { SECRETS, SECRET_IDS, TITLE_SECRETS, type SecretId, type TitleSecretId } from "@/lib/game/secrets";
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
  const titleSecret = Object.hasOwn(TITLE_SECRETS, egg) ? TITLE_SECRETS[egg as unknown as TitleSecretId] : null;
  if (titleSecret) {
    // title finds: add the title once; it becomes the active title if the hero has none
    const { title } = titleSecret;
    const isNew = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${character.id}:secret-${egg}`}))`;
      const c = await tx.character.findUniqueOrThrow({ where: { id: character.id }, select: { titles: true, activeTitle: true } });
      if (c.titles.includes(title)) return false;
      await tx.character.update({ where: { id: character.id }, data: { titles: { push: title }, ...(c.activeTitle ? {} : { activeTitle: title }) } });
      return true;
    });
    return json({ title, isNew });
  }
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
