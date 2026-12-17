import { cookies } from "next/headers";
import { checkPassword, cookieOptions, REMEMBER_COOKIE, REMEMBER_SECONDS, SESSION_COOKIE, sessionToken } from "@/lib/auth";

const fails = new Map<string, { n: number; until: number }>();

export async function POST(request: Request) {
  // Slow down password guessing: 5 misses per address locks it for a minute (per server instance).
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const f = fails.get(ip);
  if (f && f.n >= 5 && f.until > Date.now()) {
    return Response.json({ error: "Too many tries. Wait a minute." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as { password?: unknown; remember?: unknown } | null;
  const password = typeof body?.password === "string" ? body.password : "";
  let ok: boolean;
  try {
    ok = await checkPassword(password);
  } catch (err) {
    console.error("could not check the password", err);
    return Response.json({ error: "Can't reach the database right now. Try again in a moment." }, { status: 503 });
  }
  if (!ok) {
    const n = f && f.until > Date.now() ? f.n + 1 : 1;
    fails.set(ip, { n, until: Date.now() + 60_000 });
    return Response.json({ error: "Wrong password." }, { status: 401 });
  }
  fails.delete(ip);
  // "Remember this device": a long-lived cookie, renewed on every visit by the proxy.
  // Otherwise a session cookie that ends when the browser closes.
  (await cookies()).set(SESSION_COOKIE, await sessionToken(), {
    ...cookieOptions(request),
    ...(body?.remember === false ? {} : { maxAge: REMEMBER_SECONDS }),
  });
  if (body?.remember === false) (await cookies()).delete(REMEMBER_COOKIE);
  else (await cookies()).set(REMEMBER_COOKIE, "1", { ...cookieOptions(request), maxAge: REMEMBER_SECONDS });
  return Response.json({ ok: true });
}

export async function DELETE() {
  (await cookies()).delete(SESSION_COOKIE);
  (await cookies()).delete(REMEMBER_COOKIE);
  return Response.json({ ok: true });
}
