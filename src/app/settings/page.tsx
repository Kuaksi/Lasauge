import { isNameAccount } from "@/lib/auth/name-login";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/server/db";
import { renameAvailableAt } from "@/lib/server/rename";
import { SettingsClient } from "./SettingsClient";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const hero = await db.character.findUnique({ where: { userId: user.id }, select: { name: true, nameChangedAt: true } });
  return <SettingsClient email={user.email} emailVerified={user.emailVerified} nameLogin={isNameAccount(user.email) ? user.name : null} hero={hero ? { name: hero.name, renameAt: renameAvailableAt(hero)?.toISOString() ?? null } : null} />;
}
