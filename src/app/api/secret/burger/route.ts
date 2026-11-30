import { fromDbClass } from "@/lib/character/classes";
import { handler, json, limit, requireApiCharacter } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { createDrop } from "@/lib/server/drops";
import { itemView } from "@/lib/server/run";

/**
 * Hidden: clicking the burger on the PH Burgers sign in town gives the LASAUGE! PH Burger Hat — the only
 * LASAUGE! item anyone can claim, once per hero.
 */
export const POST = handler(async (req) => {
  const { character } = await requireApiCharacter(req);
  await limit(req, "secret-burger", 10, 60_000, character.id);
  const cls = fromDbClass(character.class);
  const item = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${character.id}))`; // one claim per hero, even with double clicks
    const had = await tx.item.findFirst({ where: { characterId: character.id, source: "secret-burger" } });
    if (had) return null;
    return createDrop(tx, { characterId: character.id, cls, slot: "helmet", tier: "lasauge", itemLevel: character.level, source: "secret-burger", lasaugeId: "ph-burger-hat" });
  });
  return json({ item: item ? itemView(item, cls) : null });
});
