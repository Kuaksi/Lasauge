import "server-only";
import { hashPassword } from "@/lib/auth/passwords";
import { isNameAccount, nameEmail, nameKey as loginKey, namePassword } from "@/lib/auth/name-login";
import { cleanName, nameKey, validateName } from "@/lib/character/names";
import type { Character } from "@/generated/prisma/client";
import { HttpError } from "./api";
import { db } from "./db";

/** Renames are free but limited to one per week (so names stay recognisable on the leaderboards). */
export const RENAME_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export function renameAvailableAt(c: Pick<Character, "nameChangedAt">): Date | null {
  if (!c.nameChangedAt) return null;
  const at = new Date(c.nameChangedAt.getTime() + RENAME_COOLDOWN_MS);
  return at.getTime() > Date.now() ? at : null;
}

/**
 * Rename the hero. For name-login accounts the login name changes too: from now on you log in with the new
 * name (the old one is free for someone else).
 */
export async function renameHero(character: Character, userId: string, raw: string, now = new Date()) {
  const name = cleanName(raw);
  const problem = validateName(name);
  if (problem) throw new HttpError(400, problem);
  const wait = character.nameChangedAt && character.nameChangedAt.getTime() + RENAME_COOLDOWN_MS - now.getTime();
  if (wait && wait > 0) throw new HttpError(429, `You can rename again in ${Math.ceil(wait / 86_400_000)} day(s).`);
  if (name === character.name) throw new HttpError(400, "That's already your name.");

  return db.$transaction(async (tx) => {
    const other = await tx.character.findUnique({ where: { nameKey: nameKey(name) }, select: { id: true } });
    if (other && other.id !== character.id) throw new HttpError(409, "Another hero already has that name.");
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    let loginChanged = false;
    if (isNameAccount(user.email)) {
      const key = loginKey(name);
      if (!key) throw new HttpError(400, "Pick a name with at least 3 letters.");
      const email = nameEmail(key);
      if (email !== user.email) {
        const clash = await tx.user.findUnique({ where: { email }, select: { id: true } });
        if (clash && clash.id !== userId) throw new HttpError(409, "Someone already logs in with that name.");
        await tx.user.update({ where: { id: userId }, data: { email, name } });
        await tx.account.updateMany({ where: { userId, providerId: "credential" }, data: { accountId: userId, password: await hashPassword(namePassword(key)) } });
        loginChanged = true;
      } else await tx.user.update({ where: { id: userId }, data: { name } });
    }
    await tx.character.update({ where: { id: character.id }, data: { name, nameKey: nameKey(name), nameChangedAt: now } });
    return { name, loginChanged };
  });
}
