import { cookies } from "next/headers";
import { checkPassword, SESSION_COOKIE, sessionToken } from "@/lib/auth";

const fails = new Map<string, { n: number; until: number }>();

export async function POST(request: Request) {
  if (!process.env.APP_PASSWORD) {
    return Response.json({ error: "APP_PASSWORD isn't set on the server yet, so nobody can log in." }, { status: 503 });
  }
  // Slow down password guessing: 5 misses per address locks it for a minute (per server instance).
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const f = fails.get(ip);
  if (f && f.n >= 5 && f.until > Date.now()) {
    return Response.json({ error: "Too many tries. Wait a minute." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  const password = typeof body?.password === "string" ? body.password : "";
  if (!(await checkPassword(password))) {
    const n = f && f.until > Date.now() ? f.n + 1 : 1;
    fails.set(ip, { n, until: Date.now() + 60_000 });
    return Response.json({ error: "Wrong password." }, { status: 401 });
  }
  fails.delete(ip);
  (await cookies()).set(SESSION_COOKIE, (await sessionToken())!, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return Response.json({ ok: true });
}

export async function DELETE() {
  (await cookies()).delete(SESSION_COOKIE);
  return Response.json({ ok: true });
}
