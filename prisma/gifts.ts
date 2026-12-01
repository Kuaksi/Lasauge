/**
 * One-time gifts, run on every deploy right after the seed (see `vercel-build`). Each gift arrives as an
 * in-game letter with the item attached (claimed from the 📬 Mail page). A letter is only ever sent once per
 * hero: mail is unique by (hero, key).
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { fromDbClass } from "../src/lib/character/classes";
import { SLOTS, unlockedSlots, type Slot } from "../src/lib/game/config";
import { GIFT_COSMETICS, uniquesFor } from "../src/lib/gear/uniques";
import { RAID_BOSSES, raiderTitle } from "../src/lib/raid/config";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

/** A random Mythic one-of-a-kind, by letter, for the first hero found by these names (case-insensitive). */
const MYTHIC_GIFTS: { key: string; names: string[]; subject: string; body: string }[] = [
  {
    key: "gift-tolmen-mythic",
    names: ["Tolmen Culo", "Tolmen"],
    subject: "A special delivery for you!",
    body: "Tolmen,\n\nThe Lasauge crew sends you a one-of-a-kind MYTHIC item. Nobody else in the game can own this one.\n\nWear it with pride (and don't let it go to your head).\n\n— Lasauge",
  },
];

/** Whole cosmetic sets, by letter. */
const COSMETIC_GIFTS: { key: string; names: string[]; set: string; subject: string; body: string }[] = [
  {
    key: "gift-kuaksi-ac-set",
    names: ["Kuaksi"],
    set: "Assassin's Creed",
    subject: "The Brotherhood welcomes you",
    body: "Kuaksi,\n\nA full Assassin's Creed set: hood, robes, trousers, hidden blade bracers, boots, sash and half-cape.\n\nWear it from the ✨ Cosmetics tab in your Bag — it's worn over your gear, so your stats stay the same.\n\nNothing is true; everything is permitted.\n\n— Lasauge",
  },
];

/** Special titles, by letter; the title becomes the one shown next to the hero's name. */
const TITLE_GIFTS: { key: string; names: string[]; title: string; subject: string; body: string }[] = [
  {
    key: "gift-kuaksi-creator",
    names: ["Kuaksi"],
    title: "The Creator",
    subject: "A title only one hero will ever have",
    body: "Kuaksi,\n\nYou made this world, so from now on you are known as THE CREATOR.\n\nThe title is already shown next to your name. You can switch titles anytime on the Hero page.\n\n— Lasauge",
  },
];

async function titleGifts() {
  for (const gift of TITLE_GIFTS) {
    const hero = await findHero(gift.names);
    if (!hero) {
      console.log(`gift ${gift.key}: no hero named ${gift.names.join(" / ")} yet`);
      continue;
    }
    if (await db.mail.findUnique({ where: { characterId_key: { characterId: hero.id, key: gift.key } } })) {
      console.log(`gift ${gift.key}: already given`);
      continue;
    }
    await db.character.update({ where: { id: hero.id }, data: { titles: hero.titles.includes(gift.title) ? hero.titles : [...hero.titles, gift.title], activeTitle: gift.title } });
    await db.mail.create({ data: { characterId: hero.id, key: gift.key, from: "The Lasauge crew", subject: gift.subject, body: gift.body } });
    console.log(`gift ${gift.key}: ${hero.name} is now "${gift.title}"`);
  }
}

/** Everyone who already took part in a raid gets its raider title (new raiders get it as they play). */
async function raiderTitles() {
  let n = 0;
  for (const raid of await db.raid.findMany({ select: { id: true, bossId: true } })) {
    const boss = RAID_BOSSES.find((b) => b.id === raid.bossId);
    if (!boss) continue;
    const title = raiderTitle(boss);
    n += await db.$executeRaw`UPDATE "Character" c SET titles = array_append(c.titles, ${title})
      FROM "RaidContribution" rc
      WHERE rc."raidId" = ${raid.id} AND rc."characterId" = c.id
        AND (rc."fightDamage" > 0 OR rc."triviaDamage" > 0 OR rc."supportCasts" > 0)
        AND NOT (${title} = ANY(c.titles))`;
  }
  console.log(`raider titles: ${n} given`);
}

async function findHero(names: string[]) {
  for (const name of names) {
    const hero = await db.character.findUnique({ where: { nameKey: name.replace(/\s+/g, " ").trim().toLowerCase() } });
    if (hero) return hero;
  }
  return null;
}

const shuffle = <T,>(xs: T[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

async function main() {
  for (const gift of MYTHIC_GIFTS) {
    let hero = null;
    for (const name of gift.names) {
      hero = await db.character.findUnique({ where: { nameKey: name.replace(/\s+/g, " ").trim().toLowerCase() } });
      if (hero) break;
    }
    if (!hero) {
      console.log(`gift ${gift.key}: no hero named ${gift.names.join(" / ")} yet`);
      continue;
    }
    if (await db.mail.findUnique({ where: { characterId_key: { characterId: hero.id, key: gift.key } } })) {
      console.log(`gift ${gift.key}: letter already sent`);
      continue;
    }
    const cls = fromDbClass(hero.class);
    // prefer slots the hero can already wear; pick a Mythic nobody owns (or has waiting in a letter)
    const unlocked = unlockedSlots(hero.level);
    const order: Slot[] = [...shuffle(unlocked), ...shuffle(SLOTS.filter((s) => !unlocked.includes(s)))];
    const owned = (await db.item.findMany({ where: { uniqueId: { not: null } }, select: { uniqueId: true } })).map((i) => i.uniqueId);
    const mailed = (await db.mail.findMany({ where: { claimedAt: null }, select: { attachment: true } })).map((m) => (m.attachment as { uniqueId?: string } | null)?.uniqueId);
    const taken = new Set([...owned, ...mailed]);
    let unique = null;
    for (const slot of order) {
      const free = uniquesFor(cls, slot).filter((u) => !taken.has(u.id));
      if (free.length) {
        unique = free[Math.floor(Math.random() * free.length)];
        break;
      }
    }
    await db.mail.create({
      data: {
        characterId: hero.id,
        key: gift.key,
        from: "The Lasauge crew",
        subject: gift.subject,
        body: gift.body,
        attachment: unique ? { kind: "item", tier: "mythic", slot: unique.slot, uniqueId: unique.id } : { kind: "item", tier: "legendary" },
      },
    });
    console.log(`gift ${gift.key}: letter sent to ${hero.name} with ${unique ? `"${unique.name}"` : "a Legendary (every Mythic is taken)"}`);
  }
}

async function cosmeticGifts() {
  for (const gift of COSMETIC_GIFTS) {
    const hero = await findHero(gift.names);
    if (!hero) {
      console.log(`gift ${gift.key}: no hero named ${gift.names.join(" / ")} yet`);
      continue;
    }
    if (await db.mail.findUnique({ where: { characterId_key: { characterId: hero.id, key: gift.key } } })) {
      console.log(`gift ${gift.key}: letter already sent`);
      continue;
    }
    const ids = GIFT_COSMETICS.filter((g) => g.set === gift.set).map((g) => g.id);
    await db.mail.create({ data: { characterId: hero.id, key: gift.key, from: "The Lasauge crew", subject: gift.subject, body: gift.body, attachment: { kind: "cosmetics", set: gift.set, ids } } });
    console.log(`gift ${gift.key}: letter sent to ${hero.name} with ${ids.length} ${gift.set} cosmetics`);
  }
}

main()
  .then(cosmeticGifts)
  .then(titleGifts)
  .then(raiderTitles)
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
