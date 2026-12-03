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
import { GIFT_COSMETICS, UNIQUE_BY_ID, uniquesFor } from "../src/lib/gear/uniques";
import { generateItem } from "../src/lib/gear/items";
import type { Slot as GearSlot, Tier } from "../src/lib/game/config";
import { RAID_BOSSES, raiderTitle } from "../src/lib/raid/config";
import { SET_CHOICE_GIFT } from "../src/lib/game/gifts";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

/** A random Mythic one-of-a-kind, by letter, for the first hero found by these names (case-insensitive). */
const MYTHIC_GIFTS: { key: string; names: string[]; subject: string; body: string }[] = [
  {
    key: "gift-tolmen-mythic",
    names: ["Tolmen Culo", "Tolmen"],
    subject: "A special delivery for you!",
    body: "Tolmen,\n\nThe Lasauge crew sends you a one-of-a-kind MYTHIC item. Nobody else in the game can own this one.\n\nWear it with pride (and don't let it go to your head).\n\n— Lasauge",
  },
  {
    key: "gift-bryan-mythic",
    names: ["Bryan"],
    subject: "A special delivery for you!",
    body: "Bryan,\n\nThe Lasauge crew sends you a one-of-a-kind MYTHIC item. Nobody else in the game can own this one.\n\nWear it well — and keep those feet out of the pictures. 🦶\n\n— Lasauge",
  },
];

/** Whole cosmetic sets, by letter. */
const COSMETIC_GIFTS: { key: string; names: string[]; set: string; ids?: string[]; subject: string; body: string }[] = [
  {
    key: "gift-kuaksi-ac-set",
    names: ["Kuaksi"],
    set: "Assassin's Creed",
    subject: "The Brotherhood welcomes you",
    body: "Kuaksi,\n\nA full Assassin's Creed set: hood, robes, trousers, hidden blade bracers, boots, sash and half-cape.\n\nWear it from the ✨ Cosmetics tab in your Bag — it's worn over your gear, so your stats stay the same.\n\nNothing is true; everything is permitted.\n\n— Lasauge",
  },
  {
    key: "gift-nerrry-eggplant",
    names: ["Nerrry"],
    set: "The Big Black Eggplant",
    ids: ["big-eggplant"],
    subject: "🍆 Special delivery (handle with care)",
    body: "Nerrry,\n\nThe crew had this one made just for you: NERRRY'S THIRD LEG. A big black eggplant. Huge, shiny, one of a kind. We all know what it means.\n\nWear it as pants from the ✨ Cosmetics tab in your Bag (it doesn't change your stats, only your reputation). Everyone in town will see it.\n\n— Lasauge",
  },
  {
    key: "gift-kuaksi-angel-wings",
    names: ["Kuaksi"],
    set: "Angel Wings",
    ids: ["angel-wings"],
    subject: "😇 A pair of Angel Wings",
    body: "Kuaksi,\n\nEvery creator deserves wings. These Angel Wings were made just for you: nobody else has them.\n\nWear them from the ✨ Cosmetics tab in your Bag (they go in the cape slot and don't change your stats).\n\n— Lasauge",
  },
  {
    key: "gift-kuaksi-creator-aura",
    names: ["Kuaksi"],
    set: "Creator's Spark",
    ids: ["creator-spark"],
    subject: "✦ The Creator Aura",
    body: "Kuaksi,\n\nBefore there was a town, a dungeon or a single slime, there was a spark. This is it.\n\nThe CREATOR'S SPARK is a ring that wakes the Creator Aura · Genesis: a living galaxy around you, stars twinkling in it, a golden halo over your head, three little worlds orbiting you and a constellation ring under your feet. Nobody else in the game will ever have it.\n\nWear it from the ✨ Cosmetics tab in your Bag (ring slot, no stat change). Everyone in town will see it.\n\n— Lasauge",
  },
];

/** Town vehicles, by letter. */
const VEHICLE_GIFTS: { key: string; names: string[]; vehicle: string; subject: string; body: string }[] = [
  {
    key: "gift-aerd-caponera",
    names: ["Aerd"],
    vehicle: "caponera",
    subject: "🛺 Your Caponera Nicaragüense",
    body: "Aerd,\n\nA genuine Caponera Nicaragüense, red as a Toña label, with flecos on the roof and AERD on the plate. Nobody else has one.\n\nClaim it, then tap 🛺 Ride on the town map to cruise around. It's faster than walking, and everyone in town will see you drive by.\n\n— Lasauge",
  },
];

async function vehicleGifts() {
  for (const gift of VEHICLE_GIFTS) {
    const hero = await findHero(gift.names);
    if (!hero) {
      console.log(`gift ${gift.key}: no hero named ${gift.names.join(" / ")} yet`);
      continue;
    }
    if (await db.mail.findUnique({ where: { characterId_key: { characterId: hero.id, key: gift.key } } })) {
      console.log(`gift ${gift.key}: letter already sent`);
      continue;
    }
    await db.mail.create({ data: { characterId: hero.id, key: gift.key, from: "The Lasauge crew", subject: gift.subject, body: gift.body, attachment: { kind: "vehicle", id: gift.vehicle } } });
    console.log(`gift ${gift.key}: letter sent to ${hero.name}`);
  }
}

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

/**
 * One-time hero makeovers. Kuaksi (the game's creator) becomes a Warrior of the hidden Creator race with bright
 * blue skin. Every item keeps its rarity but is re-rolled for a Warrior (class-only Mythics are swapped for a free
 * Warrior/any-class Mythic in the same slot); cosmetics stay; talents are reset so the points can be re-spent.
 */
const MAKEOVERS: { key: string; names: string[]; cls: "WARRIOR"; race: "creator"; skinTone: number; subject: string; body: string }[] = [
  {
    key: "makeover-kuaksi-creator-warrior",
    names: ["Kuaksi"],
    cls: "WARRIOR",
    race: "creator",
    skinTone: 14,
    subject: "Reforged as a Creator Warrior",
    body: "Kuaksi,\n\nYou are now a WARRIOR of the Creator race — the only one in the game, bright blue from head to toe.\n\nAll your gear kept its rarity and was reforged with Warrior stats. Your talent points were refunded: spend them on the Warrior tree on the Hero page.\n\n— Lasauge",
  },
];

async function makeovers() {
  for (const m of MAKEOVERS) {
    const hero = await findHero(m.names);
    if (!hero) {
      console.log(`makeover ${m.key}: no hero named ${m.names.join(" / ")} yet`);
      continue;
    }
    if (await db.mail.findUnique({ where: { characterId_key: { characterId: hero.id, key: m.key } } })) {
      console.log(`makeover ${m.key}: already done`);
      continue;
    }
    const cls = fromDbClass(m.cls);
    await db.$transaction(async (tx) => {
      const appearance = { ...((hero.appearance ?? {}) as Record<string, unknown>), race: m.race, skinTone: m.skinTone };
      await tx.character.update({ where: { id: hero.id }, data: { class: m.cls, appearance, talents: {}, loadout: [] } });
      const items = await tx.item.findMany({ where: { characterId: hero.id, tier: { not: "lasauge" } } });
      const taken = new Set((await tx.item.findMany({ where: { uniqueId: { not: null } }, select: { uniqueId: true } })).map((i) => i.uniqueId));
      for (const it of items) {
        const slot = it.slot as GearSlot, tier = it.tier as Tier;
        let unique = it.uniqueId ? UNIQUE_BY_ID[it.uniqueId] : undefined;
        if (unique && unique.cls !== null && unique.cls !== cls) {
          // a class-only Mythic: trade it for a free one this class can use in the same slot
          taken.delete(unique.id);
          const free = uniquesFor(cls, slot).filter((u) => !taken.has(u.id));
          unique = free.length ? free[Math.floor(Math.random() * free.length)] : undefined;
          if (unique) taken.add(unique.id);
        }
        const gen = generateItem({ cls, slot, tier, itemLevel: it.itemLevel, unique, noSet: !it.setId });
        await tx.item.update({ where: { id: it.id }, data: { name: gen.name, baseType: gen.baseType, stats: gen.stats, uniqueEffect: gen.uniqueEffect, setId: gen.setId, uniqueId: gen.uniqueId } });
      }
      await tx.mail.create({ data: { characterId: hero.id, key: m.key, from: "The Lasauge crew", subject: m.subject, body: m.body } });
      console.log(`makeover ${m.key}: ${hero.name} is now a ${m.race} ${m.cls.toLowerCase()} (${items.length} items reforged)`);
    });
  }
}

/** The "pick a cosmetic set" letter for every hero who doesn't have it yet (new heroes get it at creation). */
async function setChoiceForEveryone() {
  const heroes = await db.character.findMany({ where: { mail: { none: { key: SET_CHOICE_GIFT.key } } }, select: { id: true } });
  if (heroes.length)
    await db.mail.createMany({
      data: heroes.map((h) => ({ characterId: h.id, key: SET_CHOICE_GIFT.key, from: SET_CHOICE_GIFT.from, subject: SET_CHOICE_GIFT.subject, body: SET_CHOICE_GIFT.body, attachment: SET_CHOICE_GIFT.attachment })),
      skipDuplicates: true,
    });
  console.log(`set choice letter: sent to ${heroes.length} heroes`);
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
    const ids = gift.ids ?? GIFT_COSMETICS.filter((g) => g.set === gift.set).map((g) => g.id);
    await db.mail.create({ data: { characterId: hero.id, key: gift.key, from: "The Lasauge crew", subject: gift.subject, body: gift.body, attachment: { kind: "cosmetics", set: gift.set, ids } } });
    console.log(`gift ${gift.key}: letter sent to ${hero.name} with ${ids.length} ${gift.set} cosmetics`);
  }
}

/** Cosmetics renamed after they were handed out: bring the copies already in bags up to date. */
async function renameCosmetics() {
  const r = await db.item.updateMany({ where: { tier: "lasauge", baseType: "big-eggplant", NOT: { name: "Nerrry's Third Leg" } }, data: { name: "Nerrry's Third Leg" } });
  if (r.count) console.log(`renamed ${r.count} eggplant(s)`);
}

main()
  .then(renameCosmetics)
  .then(makeovers)
  .then(cosmeticGifts)
  .then(vehicleGifts)
  .then(titleGifts)
  .then(raiderTitles)
  .then(setChoiceForEveryone)
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
