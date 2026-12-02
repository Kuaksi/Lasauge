import "server-only";
import { parseAppearance } from "@/lib/character/appearance";
import { fromDbClass } from "@/lib/character/classes";
import { partyPets } from "@/lib/combat/profile";
import { MAP_H, MAP_W } from "@/lib/town/layout";
import { TOWN_CHAT, TOWN_LIVE, VEHICLES, isVehicle } from "@/lib/town/vehicles";
import type { Character } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { equippedTiers } from "./character";
import { db } from "./db";

const LOOKS = ["front", "back", "side-left", "side-right"] as const;
export type TownLook = (typeof LOOKS)[number];
export const isLook = (v: unknown): v is TownLook => LOOKS.includes(v as TownLook);

/** Chat messages newer than `since` (or the recent history), oldest first. */
async function chatSince(since: Date | null) {
  const rows = await db.townChat.findMany({
    where: since ? { createdAt: { gt: since } } : { createdAt: { gt: new Date(Date.now() - 24 * 3600_000) } },
    orderBy: { createdAt: "desc" },
    take: TOWN_CHAT.history,
    include: { character: { select: { name: true } } },
  });
  return rows.reverse().map((m) => ({ id: m.id, from: m.character.name, fromId: m.characterId, text: m.text, at: m.createdAt.toISOString() }));
}

/** I'm in town at (x, y): remember it, and tell me who else is here and what was said. */
export async function townPulse(me: Character, p: { x: number; y: number; look: TownLook; moving: boolean; since: string | null }) {
  const now = new Date();
  const x = Math.min(MAP_W, Math.max(0, p.x)), y = Math.min(MAP_H, Math.max(0, p.y));
  await db.townPresence.upsert({ where: { characterId: me.id }, create: { characterId: me.id, x, y, look: p.look, moving: p.moving, at: now }, update: { x, y, look: p.look, moving: p.moving, at: now } });
  const here = await db.townPresence.findMany({
    where: { at: { gt: new Date(now.getTime() - TOWN_LIVE.goneMs) }, characterId: { not: me.id } },
    take: 30,
    include: { character: { include: { items: { where: { equipped: true }, select: { slot: true, tier: true, equipped: true, uniqueId: true, baseType: true } } } } },
  });
  const since = p.since ? new Date(p.since) : null;
  const players = here.map(({ character: c, ...pos }) => {
    const cls = fromDbClass(c.class);
    const pet = partyPets(cls, c.party)[0];
    return {
      id: c.id,
      name: c.name,
      cls,
      level: c.level,
      title: c.activeTitle,
      appearance: parseAppearance(c.appearance),
      gear: equippedTiers(c.items),
      riding: c.riding && c.vehicles.includes(c.riding) && isVehicle(c.riding) ? c.riding : null,
      pet: pet ? { sprite: pet.sprite, grade: pet.grade, name: pet.name } : null,
      x: pos.x,
      y: pos.y,
      look: pos.look as TownLook,
      moving: pos.moving,
    };
  });
  return { players, chat: await chatSince(since && !Number.isNaN(since.getTime()) ? since : null), now: now.toISOString() };
}

/** Leaving the town (closing the page or going into a building). */
export async function townLeave(me: Character) {
  await db.townPresence.deleteMany({ where: { characterId: me.id } });
}

export function cleanChat(text: string) {
  return text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, TOWN_CHAT.maxLength);
}

export async function townSay(me: Character, raw: string) {
  const text = cleanChat(raw);
  if (!text) throw new HttpError(400, "Type something first.");
  const m = await db.townChat.create({ data: { characterId: me.id, text } });
  // keep the table small: a week of chat is plenty
  if (Math.random() < 0.05) await db.townChat.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 7 * 24 * 3600_000) } } });
  return { id: m.id, from: me.name, fromId: me.id, text: m.text, at: m.createdAt.toISOString() };
}

/** Get on (or off, with null) one of your vehicles. */
export async function townRide(me: Character, vehicle: string | null) {
  if (vehicle !== null && (!isVehicle(vehicle) || !me.vehicles.includes(vehicle))) throw new HttpError(403, "You don't own that ride.");
  await db.character.update({ where: { id: me.id }, data: { riding: vehicle } });
  return { riding: vehicle, name: vehicle ? VEHICLES[vehicle].name : null };
}
