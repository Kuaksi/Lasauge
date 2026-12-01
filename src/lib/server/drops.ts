import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { ClassId } from "@/lib/character/classes";
import type { Slot, Tier } from "@/lib/game/config";
import { generateItem } from "@/lib/gear/items";
import { LASAUGE_BY_ID, LASAUGE_ITEMS, uniquesFor } from "@/lib/gear/uniques";

/**
 * Create a gear drop. A Mythic roll becomes one of the one-of-a-kind uniques that nobody owns yet;
 * if every unique for that class + slot is taken, it drops as Legendary instead.
 */
export async function createDrop(
  tx: Prisma.TransactionClient,
  opts: { characterId: string; cls: ClassId; slot: Slot; tier: Tier; itemLevel: number; source: string; lasaugeId?: string },
) {
  let tier = opts.tier;
  let unique;
  let slot = opts.slot;
  if (tier === "lasauge") {
    // one of the 5 cosmetic LASAUGE! items (anyone can get any of them), whatever slot the question was for
    // a named cosmetic (LASAUGE! or a mailed gift), else a random LASAUGE! drop
    unique = (opts.lasaugeId && LASAUGE_BY_ID[opts.lasaugeId]) || LASAUGE_ITEMS[Math.floor(Math.random() * LASAUGE_ITEMS.length)];
    slot = unique.slot;
  }
  if (tier === "mythic") {
    const candidates = uniquesFor(opts.cls, opts.slot);
    const taken = new Set(
      (await tx.item.findMany({ where: { uniqueId: { in: candidates.map((u) => u.id) } }, select: { uniqueId: true } })).map((i) => i.uniqueId),
    );
    const free = candidates.filter((u) => !taken.has(u.id));
    if (free.length) unique = free[Math.floor(Math.random() * free.length)];
    else tier = "legendary";
  }
  const gen = generateItem({ cls: opts.cls, slot, tier, itemLevel: opts.itemLevel, unique });
  return tx.item.create({ data: { characterId: opts.characterId, ...gen, stats: gen.stats, source: opts.source } });
}
