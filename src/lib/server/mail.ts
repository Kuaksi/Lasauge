import "server-only";
import { TIERS, type Slot, type Tier } from "@/lib/game/config";
import { DAILY_REWARD_COSMETICS, GIFT_COSMETICS, LASAUGE_BY_ID, UNIQUE_BY_ID } from "@/lib/gear/uniques";
import type { Character } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { db } from "./db";
import { grantCosmetic } from "./cosmetics";
import { VEHICLES, isVehicle } from "@/lib/town/vehicles";

/** A cosmetic handed over by a letter. */
export interface CosmeticView { id: string; name: string; slot: Slot }
const view = (id: string): CosmeticView => ({ id, name: LASAUGE_BY_ID[id].name, slot: LASAUGE_BY_ID[id].slot });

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

/**
 * Claim a letter's attachment (exactly once). Everything is a cosmetic now: an old "item" letter gives its
 * one-of-a-kind as a cosmetic, or a random cosmetic the hero doesn't have yet.
 */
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
    if (m.attachment.kind === "vehicle") {
      const v = m.attachment.id;
      if (!c.vehicles.includes(v)) await tx.character.update({ where: { id: c.id }, data: { vehicles: { push: v }, riding: c.riding ?? v } });
      return { items: [] as CosmeticView[], vehicle: { id: v, name: VEHICLES[v].name } };
    }
    const a = m.attachment.kind === "choice" ? { kind: "cosmetics" as const, set: choice!, ids: GIFT_COSMETICS.filter((g) => g.set === choice).map((g) => g.id) } : m.attachment;
    if (m.attachment.kind === "choice") await tx.mail.update({ where: { id: m.id }, data: { chosen: choice } });
    let ids: string[];
    if (a.kind === "cosmetics") ids = a.ids;
    else if (a.uniqueId && LASAUGE_BY_ID[a.uniqueId]) ids = [a.uniqueId];
    else {
      const have = new Set((await tx.item.findMany({ where: { characterId: c.id, tier: "lasauge" }, select: { baseType: true } })).map((i) => i.baseType));
      const left = DAILY_REWARD_COSMETICS.filter((u) => !have.has(u.id));
      ids = left.length ? [left[Math.floor(Math.random() * left.length)].id] : [];
    }
    // every piece (one of each per hero)
    const items: CosmeticView[] = [];
    for (const id of ids) if (await grantCosmetic(tx, c.id, id, `mail-${m.key}`)) items.push(view(id));
    return { items };
  });
}
