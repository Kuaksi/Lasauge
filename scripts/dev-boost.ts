/** Dev only: boost a character for testing. Usage: tsx scripts/dev-boost.ts <name> [level] [tier] */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { fromDbClass } from "../src/lib/character/classes";
import { generateItem } from "../src/lib/gear/items";
import { SLOTS, type Tier } from "../src/lib/game/config";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const [name, levelArg = "30", tierArg = "mythic"] = process.argv.slice(2);
(async () => {
  const c = await db.character.findUniqueOrThrow({ where: { nameKey: name.toLowerCase() } });
  const level = Number(levelArg);
  await db.character.update({ where: { id: c.id }, data: { level, xp: 0, essence: 5000, gold: 1000 } });
  await db.item.updateMany({ where: { characterId: c.id }, data: { equipped: false } });
  for (const slot of SLOTS) {
    const it = generateItem({ cls: fromDbClass(c.class), slot, tier: tierArg as Tier, itemLevel: level });
    await db.item.create({ data: { characterId: c.id, ...it, stats: it.stats, equipped: true, source: "dev" } });
  }
  console.log(`boosted ${c.name} to Lv ${level} with ${tierArg} gear`);
  await db.$disconnect();
})();
