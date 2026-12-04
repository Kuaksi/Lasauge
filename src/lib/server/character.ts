import { isVehicle } from "@/lib/town/vehicles";
import "server-only";
import type { Appearance } from "@/lib/character/appearance";
import { parseAppearance } from "@/lib/character/appearance";
import { fromDbClass, toDbClass, type ClassId } from "@/lib/character/classes";
import { cleanName, nameKey } from "@/lib/character/names";
import { TRIVIA_SLOTS, type Slot, type Tier } from "@/lib/game/config";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";
import { dayKeyFor, msUntilReset } from "@/lib/time/day";
import type { Character, Item } from "@/generated/prisma/client";
import { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { PET_BY_ID, parsePartyEntry } from "@/lib/game/pets";
import { pendingDuels } from "./arena";
import { HttpError } from "./api";
import { unreadMail } from "./mail";
import { SET_CHOICE_GIFT } from "@/lib/game/gifts";
import { SIMPLE_VERSION, ensureSimple, grantCosmetic } from "./cosmetics";
import { MYTHIC_COSMETICS } from "@/lib/gear/uniques";

export async function isNameTaken(name: string): Promise<boolean> {
  const found = await db.character.findUnique({ where: { nameKey: nameKey(name) }, select: { id: true } });
  return !!found;
}

export async function createCharacter(userId: string, input: { name: string; cls: ClassId; appearance: Appearance }) {
  const name = cleanName(input.name);
  try {
    return await db.$transaction(async (tx) => {
      const character = await tx.character.create({
        data: {
          userId,
          name,
          nameKey: nameKey(name),
          class: toDbClass(input.cls),
          appearance: input.appearance,
          simpleVersion: SIMPLE_VERSION,
        },
      });
      // every hero owns every Mythic one-of-a-kind as a cosmetic
      for (const u of MYTHIC_COSMETICS) await grantCosmetic(tx, character.id, u.id, "simple-mythic");
      // every new hero gets the "pick a cosmetic set" gift letter
      await tx.mail.create({ data: { characterId: character.id, key: SET_CHOICE_GIFT.key, from: SET_CHOICE_GIFT.from, subject: SET_CHOICE_GIFT.subject, body: SET_CHOICE_GIFT.body, attachment: SET_CHOICE_GIFT.attachment } });
      return character;
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const target = String((e.meta as { target?: unknown })?.target ?? "");
      throw new HttpError(409, target.includes("userId") ? "You already have a hero." : "That name was just taken.");
    }
    throw e;
  }
}

/**
 * What a hero looks like: the cosmetic worn in each slot, and the plain starter look (Common) for the
 * starter slots with nothing in them, so nobody walks around in their underwear.
 */
export function equippedTiers(items: Pick<Item, "slot" | "tier" | "equipped" | "uniqueId" | "baseType">[]): EquippedTiers {
  const out: EquippedTiers = {};
  for (const slot of TRIVIA_SLOTS) if (slot !== "amulet") out[slot] = "common";
  for (const it of items) if (it.equipped && it.tier === "lasauge") out[it.slot as Slot] = `lasauge@${it.baseType}`;
  // old gear still worn by a hero who hasn't been converted yet
  for (const it of items) if (it.equipped && it.tier !== "lasauge" && !out[it.slot as Slot]?.startsWith("lasauge@")) out[it.slot as Slot] = it.uniqueId ? `${it.tier as Tier}@${it.uniqueId}` : (it.tier as Tier);
  return out;
}

export async function heroSummary(original: Character) {
  const character = await ensureSimple(original);
  const today = dayKeyFor();
  const [items, run] = await Promise.all([
    db.item.findMany({ where: { characterId: character.id, equipped: true } }),
    db.run.findUnique({ where: { characterId_dayKey: { characterId: character.id, dayKey: today } }, select: { finishedAt: true, totalScore: true } }),
  ]);
  const streakAlive = character.lastRunDay === today || character.lastRunDay === prevDay(today);
  return {
    id: character.id,
    name: character.name,
    cls: fromDbClass(character.class),
    appearance: parseAppearance(character.appearance),
    streak: streakAlive ? character.streak : 0,
    gear: equippedTiers(items),
    activeTitle: character.activeTitle,
    vehicles: character.vehicles.filter(isVehicle),
    riding: character.riding && character.vehicles.includes(character.riding) && isVehicle(character.riding) ? character.riding : null,
    titles: character.titles,
    pet: (() => {
      const entry = Array.isArray(character.party) ? (character.party as string[])[0] : undefined;
      const first = entry ? parsePartyEntry(entry) : null;
      const def = first ? PET_BY_ID[first.id] : undefined;
      return first && def ? { id: def.id, name: def.name, sprite: def.sprite, grade: first.grade } : null;
    })(),
    arenaPending: await pendingDuels(character.id),
    mailUnread: await unreadMail(character.id),
    dayKey: today,
    msUntilReset: msUntilReset(),
    quest: { started: !!run, finished: !!run?.finishedAt, score: run?.totalScore ?? 0 },
  };
}

function prevDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1, 12)).toISOString().slice(0, 10);
}

export type HeroSummary = Awaited<ReturnType<typeof heroSummary>>;
