import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { NAME_MAX, nameEmail, nameKey, namePassword } from "@/lib/auth/name-login";
import { db } from "@/lib/server/db";
import { clientIp, rateLimit } from "@/lib/server/rate-limit";

/** POST { name } — log in with just a name; creates the account the first time that name is used. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { name?: unknown };
  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  const key = nameKey(name);
  if (!key || name.length > NAME_MAX) return NextResponse.json({ error: `Pick a name with 2–${NAME_MAX} letters or numbers.` }, { status: 400 });

  if (process.env.DISABLE_AUTH_RATE_LIMIT !== "1") {
    const limit = await rateLimit(`name-login:${clientIp(req.headers)}`, 30, 15 * 60 * 1000);
    if (!limit.ok) return NextResponse.json({ error: `Too many tries. Wait ${Math.ceil(limit.retryAfter / 60)} minutes.` }, { status: 429 });
  }

  const email = nameEmail(key);
  const password = namePassword(key);
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  const res = existing
    ? await auth.api.signInEmail({ body: { email, password, rememberMe: true }, headers: req.headers, asResponse: true })
    : await auth.api.signUpEmail({ body: { email, password, name, acceptTerms: true } as never, headers: req.headers, asResponse: true });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string };
    return NextResponse.json({ error: err.message ?? "Could not log in." }, { status: res.status });
  }
  // no email to verify for name accounts
  if (!existing) await db.user.update({ where: { email }, data: { emailVerified: true } });

  const out = NextResponse.json({ ok: true, isNew: !existing, name });
  for (const c of res.headers.getSetCookie()) out.headers.append("set-cookie", c);
  return out;
}
