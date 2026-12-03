import { isVehicle } from "@/lib/town/vehicles";
import "server-only";
import type { Appearance } from "@/lib/character/appearance";
import { parseAppearance } from "@/lib/character/appearance";
import { fromDbClass, toDbClass, type ClassId } from "@/lib/character/classes";
import { cleanName, nameKey } from "@/lib/character/names";
import { generateItem } from "@/lib/gear/items";
import { PROGRESSION, STAMINA, TRIVIA_SLOTS, type Slot, type Tier } from "@/lib/game/config";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";
import { dayKeyFor, msUntilReset } from "@/lib/time/day";
import { sendQuestGift } from "./raid-gifts";
import type { Character, Item } from "@/generated/prisma/client";
import { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { parseTalents, pointsSpent, pointsTotal } from "@/lib/combat/talents";
import { partyPets } from "@/lib/combat/profile";
import { blessingsFor } from "@/lib/game/blessings";
import { pendingDuels } from "./arena";
import { HttpError } from "./api";
import { unreadMail } from "./mail";
import { SET_CHOICE_GIFT } from "@/lib/game/gifts";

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
        },
      });
      for (const slot of TRIVIA_SLOTS) {
        const item = generateItem({ cls: input.cls, slot, tier: "common", itemLevel: 1, starter: true });
        await tx.item.create({
          data: { characterId: character.id, ...item, stats: item.stats, equipped: true, source: "starter" },
        });
      }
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

export function equippedTiers(items: Pick<Item, "slot" | "tier" | "equipped" | "uniqueId" | "baseType">[]): EquippedTiers {
  const out: EquippedTiers = {};
  for (const it of items) if (it.equipped && it.tier !== "lasauge") out[it.slot as Slot] = it.uniqueId ? `${it.tier as Tier}@${it.uniqueId}` : (it.tier as Tier);
  // cosmetics override the look of their slot
  for (const it of items) if (it.equipped && it.tier === "lasauge") out[it.slot as Slot] = `lasauge@${it.baseType}`;
  return out;
}

/** Stamina for today, resetting lazily at the ET day boundary. Units are half-attempts. */
export function staminaFor(c: Pick<Character, "staminaDay" | "staminaSpentHalves" | "staminaBonus">, today = dayKeyFor()) {
  const spentHalves = c.staminaDay === today ? c.staminaSpentHalves : 0;
  const bonus = c.staminaDay === today ? c.staminaBonus : 0;
  const max = STAMINA.baseAttempts + bonus;
  return { max, remaining: Math.max(0, max - spentHalves / 2), spentHalves, bonus };
}

export async function heroSummary(character: Character) {
  const today = dayKeyFor();
  const [items, run] = await Promise.all([
    db.item.findMany({ where: { characterId: character.id, equipped: true } }),
    db.run.findUnique({ where: { characterId_dayKey: { characterId: character.id, dayKey: today } }, select: { finishedAt: true, totalScore: true } }),
  ]);
  // daily-raid make-good gift for today's quest players (a letter, before the unread count below)
  await sendQuestGift(character.id, today, !!run?.finishedAt);
  const stamina = staminaFor(character, today);
  const streakAlive = character.lastRunDay === today || character.lastRunDay === prevDay(today);
  return {
    id: character.id,
    name: character.name,
    cls: fromDbClass(character.class),
    appearance: parseAppearance(character.appearance),
    level: character.level,
    xp: character.xp,
    xpToNext: character.level >= PROGRESSION.maxLevel ? 0 : PROGRESSION.xpToNext(character.level),
    gold: character.gold,
    essence: character.essence,
    streak: streakAlive ? character.streak : 0,
    stamina,
    highestStage: character.highestStage,
    gear: equippedTiers(items),
    activeTitle: character.activeTitle,
    vehicles: character.vehicles.filter(isVehicle),
    riding: character.riding && character.vehicles.includes(character.riding) && isVehicle(character.riding) ? character.riding : null,
    titles: character.titles,
    pet: (() => {
      const first = partyPets(fromDbClass(character.class), character.party)[0];
      return first ? { id: first.id, name: first.name, sprite: first.sprite, grade: first.grade } : null;
    })(),
    abilityPoints: pointsTotal(character.level) - pointsSpent(parseTalents(character.talents)),
    blessings: blessingsFor(character.blessings, today),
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
