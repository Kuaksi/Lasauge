import "server-only";
import { fromDbClass } from "@/lib/character/classes";
import { SLOTS, TIERS, type Slot, type Tier } from "@/lib/game/config";
import { generateItem } from "@/lib/gear/items";
import { UNIQUE_BY_ID } from "@/lib/gear/uniques";
import type { Character } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { db } from "./db";
import { createDrop } from "./drops";
import { itemView } from "./run";

/** An item waiting in a letter: created in the bag when the letter is claimed. */
export interface ItemAttachment { kind: "item"; tier: Tier; slot?: Slot; uniqueId?: string }

const isAttachment = (a: unknown): a is ItemAttachment =>
  !!a && typeof a === "object" && (a as ItemAttachment).kind === "item" && TIERS.includes((a as ItemAttachment).tier);

/** Letters that are unread, or still hold something to claim. */
export async function unreadMail(characterId: string) {
  const rows = await db.mail.findMany({ where: { characterId, OR: [{ readAt: null }, { claimedAt: null }] }, select: { readAt: true, claimedAt: true, attachment: true } });
  return rows.filter((m) => !m.readAt || (!m.claimedAt && isAttachment(m.attachment))).length;
}

export async function inbox(character: Character) {
  const rows = await db.mail.findMany({ where: { characterId: character.id }, orderBy: { createdAt: "desc" }, take: 50 });
  return rows.map((m) => {
    const a = isAttachment(m.attachment) ? m.attachment : null;
    const u = a?.uniqueId ? UNIQUE_BY_ID[a.uniqueId] : null;
    return {
      id: m.id, from: m.from, subject: m.subject, body: m.body, createdAt: m.createdAt.toISOString(), read: !!m.readAt, claimed: !!m.claimedAt,
      attachment: a ? { tier: a.tier, name: u?.name ?? `${a.tier} item`, slot: u?.slot ?? a.slot ?? null } : null,
    };
  });
}

export async function readMail(character: Character, id: string) {
  await db.mail.updateMany({ where: { id, characterId: character.id, readAt: null }, data: { readAt: new Date() } });
}

/** Claim a letter's item into the bag (exactly once). A one-of-a-kind that someone else got meanwhile becomes another Mythic. */
export async function claimMail(character: Character, id: string) {
  return db.$transaction(async (tx) => {
    const m = await tx.mail.findFirst({ where: { id, characterId: character.id } });
    if (!m) throw new HttpError(404, "No such letter.");
    if (m.claimedAt) throw new HttpError(409, "Already claimed.");
    if (!isAttachment(m.attachment)) throw new HttpError(400, "Nothing to claim in this letter.");
    const won = await tx.mail.updateMany({ where: { id: m.id, claimedAt: null }, data: { claimedAt: new Date(), readAt: m.readAt ?? new Date() } });
    if (!won.count) throw new HttpError(409, "Already claimed.");
    const c = await tx.character.findUniqueOrThrow({ where: { id: character.id } });
    const cls = fromDbClass(c.class);
    const a = m.attachment;
    const u = a.uniqueId ? UNIQUE_BY_ID[a.uniqueId] : null;
    let item;
    if (u && !(await tx.item.findFirst({ where: { uniqueId: u.id }, select: { id: true } }))) {
      const gen = generateItem({ cls, slot: u.slot, tier: a.tier, itemLevel: Math.max(c.level, 5), unique: u });
      item = await tx.item.create({ data: { characterId: c.id, ...gen, stats: gen.stats, source: `mail-${m.key}` } });
    } else {
      const slot = a.slot ?? u?.slot ?? SLOTS[Math.floor(Math.random() * SLOTS.length)];
      item = await createDrop(tx, { characterId: c.id, cls, slot, tier: a.tier, itemLevel: Math.max(c.level, 5), source: `mail-${m.key}` });
    }
    return { item: itemView(item, cls) };
  });
}
