import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/server/db";
import { auth } from "./auth";

export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

/** For pages: redirect to /login when signed out. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session.user as typeof session.user & { role?: string };
}

/** For pages: require a user who has created their character. */
export async function requireCharacter() {
  const user = await requireUser();
  const character = await db.character.findUnique({ where: { userId: user.id } });
  if (!character) redirect("/create");
  return { user, character };
}
