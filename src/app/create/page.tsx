import { redirect } from "next/navigation";
import { CharacterCreator } from "@/components/create/CharacterCreator";
import { isNameAccount } from "@/lib/auth/name-login";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/server/db";

export const metadata = { title: "Create your hero" };

export default async function CreatePage() {
  const user = await requireUser();
  const existing = await db.character.findUnique({ where: { userId: user.id }, select: { id: true } });
  if (existing) redirect("/hub");
  return <CharacterCreator fixedName={isNameAccount(user.email) ? user.name : null} />;
}
