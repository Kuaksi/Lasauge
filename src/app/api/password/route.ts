import { cookies } from "next/headers";
import { checkPassword, MAX_PASSWORD, MIN_PASSWORD, cookieOptions, REMEMBER_COOKIE, REMEMBER_SECONDS, SESSION_COOKIE, sessionToken, setPassword } from "@/lib/auth";
import { canSave } from "@/lib/settings";


/** Change the password. The proxy already requires a logged-in session; the current password is asked again too. */
export async function POST(request: Request) {
  if (!canSave()) {
    return Response.json({ error: "DATABASE_URL isn't set, so a new password can't be saved." }, { status: 503 });
  }
  const body = (await request.json().catch(() => null)) as { current?: unknown; next?: unknown } | null;
  const cur = typeof body?.current === "string" ? body.current : "";
  const next = typeof body?.next === "string" ? body.next : "";
  if (next.length < MIN_PASSWORD) return Response.json({ error: `Use at least ${MIN_PASSWORD} characters.` }, { status: 400 });
  if (next.length > MAX_PASSWORD) return Response.json({ error: "That's too long." }, { status: 400 });
  if (!(await checkPassword(cur))) return Response.json({ error: "The current password is wrong." }, { status: 401 });

  await setPassword(next);
  // Keep this device logged in with a cookie signed for the new password; every other device is logged out.
  const jar = await cookies();
  const remembered = jar.get(REMEMBER_COOKIE)?.value === "1";
  jar.set(SESSION_COOKIE, await sessionToken(), { ...cookieOptions(request), ...(remembered ? { maxAge: REMEMBER_SECONDS } : {}) });
  return Response.json({ ok: true });
}
