/**
 * One-time gifts, run on every deploy right after the seed (see `vercel-build`). Each gift is applied at most
 * once: the item is tagged with the gift's `source`, and a hero who already has it is skipped.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { fromDbClass } from "../src/lib/character/classes";
import { SLOTS, unlockedSlots, type Slot } from "../src/lib/game/config";
import { generateItem } from "../src/lib/gear/items";
import { uniquesFor } from "../src/lib/gear/uniques";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

/** A random Mythic one-of-a-kind for the first hero found by these names (case-insensitive). */
const MYTHIC_GIFTS: { source: string; names: string[] }[] = [{ source: "gift-tolmen-mythic", names: ["Tolmen Culo", "Tolmen"] }];

const shuffle = <T,>(xs: T[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

async function main() {
  for (const gift of MYTHIC_GIFTS) {
    let hero = null;
    for (const name of gift.names) {
      hero = await db.character.findUnique({ where: { nameKey: name.replace(/\s+/g, " ").trim().toLowerCase() } });
      if (hero) break;
    }
    if (!hero) {
      console.log(`gift ${gift.source}: no hero named ${gift.names.join(" / ")} yet`);
      continue;
    }
    const had = await db.item.findFirst({ where: { characterId: hero.id, source: gift.source } });
    if (had) {
      console.log(`gift ${gift.source}: already given (${had.name})`);
      continue;
    }
    const cls = fromDbClass(hero.class);
    // prefer slots the hero can already wear, then any slot; pick a Mythic nobody owns yet
    const unlocked = unlockedSlots(hero.level);
    const order: Slot[] = [...shuffle(unlocked), ...shuffle(SLOTS.filter((s) => !unlocked.includes(s)))];
    const taken = new Set((await db.item.findMany({ where: { uniqueId: { not: null } }, select: { uniqueId: true } })).map((i) => i.uniqueId));
    let made = false;
    for (const slot of order) {
      const free = uniquesFor(cls, slot).filter((u) => !taken.has(u.id));
      if (!free.length) continue;
      const unique = free[Math.floor(Math.random() * free.length)];
      const gen = generateItem({ cls, slot, tier: "mythic", itemLevel: Math.max(hero.level, 5), unique });
      const item = await db.item.create({ data: { characterId: hero.id, ...gen, stats: gen.stats, source: gift.source } });
      console.log(`gift ${gift.source}: gave ${hero.name} "${item.name}" (${slot})`);
      made = true;
      break;
    }
    if (!made) console.log(`gift ${gift.source}: every Mythic is already owned`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
