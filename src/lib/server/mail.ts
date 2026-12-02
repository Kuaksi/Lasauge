import "server-only";
import { fromDbClass } from "@/lib/character/classes";
import { SLOTS, TIERS, type Slot, type Tier } from "@/lib/game/config";
import { generateItem } from "@/lib/gear/items";
import { GIFT_COSMETICS, LASAUGE_BY_ID, UNIQUE_BY_ID } from "@/lib/gear/uniques";
import type { Character } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { db } from "./db";
import { createDrop } from "./drops";
import { itemView } from "./run";
import { VEHICLES, isVehicle } from "@/lib/town/vehicles";

/** What a letter can hold: one item, or a set of cosmetics (created in the bag when claimed). */
export type ItemAttachment =
  | { kind: "item"; tier: Tier; slot?: Slot; uniqueId?: string }
  | { kind: "cosmetics"; ids: string[]; set?: string }
  /** pick ONE of these gift sets */
  | { kind: "choice"; sets: string[] }
  /** a town vehicle */
  | { kind: "vehicle"; id: string };

const isAttachment = (a: unknown): a is ItemAttachment => {
  if (!a || typeof a !== "object") return false;
  const x = a as ItemAttachment;
  if (x.kind === "item") return TIERS.includes(x.tier);
  if (x.kind === "choice") return Array.isArray(x.sets) && x.sets.length > 0;
  if (x.kind === "vehicle") return isVehicle(x.id);
  return x.kind === "cosmetics" && Array.isArray(x.ids) && x.ids.every((id) => !!LASAUGE_BY_ID[id]);
};

/** Letters that are unread, or still hold something to claim. */
export async function unreadMail(characterId: string) {
  const rows = await db.mail.findMany({ where: { characterId, OR: [{ readAt: null }, { claimedAt: null }] }, select: { readAt: true, claimedAt: true, attachment: true } });
  return rows.filter((m) => !m.readAt || (!m.claimedAt && isAttachment(m.attachment))).length;
}

export async function inbox(character: Character) {
  const rows = await db.mail.findMany({ where: { characterId: character.id }, orderBy: { createdAt: "desc" }, take: 50 });
  return rows.map((m) => {
    const a = isAttachment(m.attachment) ? m.attachment : null;
    let attachment: { tier: Tier; name: string; slot: string | null; count: number; choices?: { set: string; pieces: { id: string; name: string; slot: string }[] }[]; chosen?: string | null; vehicle?: string } | null = null;
    if (a?.kind === "item") {
      const u = a.uniqueId ? UNIQUE_BY_ID[a.uniqueId] : null;
      attachment = { tier: a.tier, name: u?.name ?? `${a.tier} item`, slot: u?.slot ?? a.slot ?? null, count: 1 };
    } else if (a?.kind === "vehicle") {
      attachment = { tier: "lasauge", name: VEHICLES[a.id].name, slot: null, count: 1, vehicle: a.id };
    } else if (a?.kind === "choice") {
      const choices = a.sets.map((set) => ({ set, pieces: GIFT_COSMETICS.filter((g) => g.set === set).map((g) => ({ id: g.id, name: g.name, slot: g.slot })) }));
      attachment = { tier: "lasauge", name: `Choose 1 of ${a.sets.length} cosmetic sets`, slot: null, count: a.sets.length, choices, chosen: m.chosen ?? null };
    } else if (a?.kind === "cosmetics") {
      attachment = a.ids.length === 1 ? { tier: "lasauge", name: LASAUGE_BY_ID[a.ids[0]].name, slot: LASAUGE_BY_ID[a.ids[0]].slot, count: 1 } : { tier: "lasauge", name: `${a.set ?? "Cosmetic"} set (${a.ids.length} pieces)`, slot: null, count: a.ids.length };
    }
    return { id: m.id, from: m.from, subject: m.subject, body: m.body, createdAt: m.createdAt.toISOString(), read: !!m.readAt, claimed: !!m.claimedAt, attachment };
  });
}

export async function readMail(character: Character, id: string) {
  await db.mail.updateMany({ where: { id, characterId: character.id, readAt: null }, data: { readAt: new Date() } });
}

/** Claim a letter's item into the bag (exactly once). A one-of-a-kind that someone else got meanwhile becomes another Mythic. */
export async function claimMail(character: Character, id: string, choice?: string) {
  return db.$transaction(async (tx) => {
    const m = await tx.mail.findFirst({ where: { id, characterId: character.id } });
    if (!m) throw new HttpError(404, "No such letter.");
    if (m.claimedAt) throw new HttpError(409, "Already claimed.");
    if (!isAttachment(m.attachment)) throw new HttpError(400, "Nothing to claim in this letter.");
    if (m.attachment.kind === "choice" && (!choice || !m.attachment.sets.includes(choice))) throw new HttpError(400, "Pick one of the sets first.");
    const won = await tx.mail.updateMany({ where: { id: m.id, claimedAt: null }, data: { claimedAt: new Date(), readAt: m.readAt ?? new Date() } });
    if (!won.count) throw new HttpError(409, "Already claimed.");
    const c = await tx.character.findUniqueOrThrow({ where: { id: character.id } });
    const cls = fromDbClass(c.class);
    if (m.attachment.kind === "vehicle") {
      const v = m.attachment.id;
      if (!c.vehicles.includes(v)) await tx.character.update({ where: { id: c.id }, data: { vehicles: { push: v }, riding: c.riding ?? v } });
      return { items: [] as ReturnType<typeof itemView>[], vehicle: { id: v, name: VEHICLES[v].name } };
    }
    const a = m.attachment.kind === "choice" ? { kind: "cosmetics" as const, set: choice!, ids: GIFT_COSMETICS.filter((g) => g.set === choice).map((g) => g.id) } : m.attachment;
    if (m.attachment.kind === "choice") await tx.mail.update({ where: { id: m.id }, data: { chosen: choice } });
    if (a.kind === "cosmetics") {
      // every piece of the set (one of each per hero)
      const items = [];
      for (const cid of a.ids) {
        const u = LASAUGE_BY_ID[cid];
        if (await tx.item.findFirst({ where: { characterId: c.id, tier: "lasauge", baseType: cid }, select: { id: true } })) continue;
        items.push(await createDrop(tx, { characterId: c.id, cls, slot: u.slot, tier: "lasauge", itemLevel: c.level, source: `mail-${m.key}`, lasaugeId: cid }));
      }
      return { items: items.map((it) => itemView(it, cls)) };
    }
    const u = a.uniqueId ? UNIQUE_BY_ID[a.uniqueId] : null;
    let item;
    if (u && !(await tx.item.findFirst({ where: { uniqueId: u.id }, select: { id: true } }))) {
      const gen = generateItem({ cls, slot: u.slot, tier: a.tier, itemLevel: Math.max(c.level, 5), unique: u });
      item = await tx.item.create({ data: { characterId: c.id, ...gen, stats: gen.stats, source: `mail-${m.key}` } });
    } else {
      const slot = a.slot ?? u?.slot ?? SLOTS[Math.floor(Math.random() * SLOTS.length)];
      item = await createDrop(tx, { characterId: c.id, cls, slot, tier: a.tier, itemLevel: Math.max(c.level, 5), source: `mail-${m.key}` });
    }
    return { items: [itemView(item, cls)] };
  });
}
