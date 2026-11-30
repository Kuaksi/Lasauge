import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { nameEmail, nameKey, namePassword } from "@/lib/auth/name-login";
import { cleanName, validateName } from "@/lib/character/names";
import { isNameTaken } from "@/lib/server/character";
import { db } from "@/lib/server/db";
import { clientIp, rateLimit } from "@/lib/server/rate-limit";

/** POST { name } — log in with just a name; creates the account the first time that name is used. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { name?: unknown };
  const name = typeof body.name === "string" ? cleanName(body.name) : "";
  const key = nameKey(name);
  if (!key) return NextResponse.json({ error: "Type your name (at least 3 letters)." }, { status: 400 });

  if (process.env.DISABLE_AUTH_RATE_LIMIT !== "1") {
    const limit = await rateLimit(`name-login:${clientIp(req.headers)}`, 30, 15 * 60 * 1000);
    if (!limit.ok) return NextResponse.json({ error: `Too many tries. Wait ${Math.ceil(limit.retryAfter / 60)} minutes.` }, { status: 429 });
  }

  const email = nameEmail(key);
  const password = namePassword(key);
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (!existing) {
    // a new name is also the hero's name, so it must follow the hero-name rules and be free
    const problem = validateName(name);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    if (await isNameTaken(name)) return NextResponse.json({ error: "Another hero already has that name. Pick a different one." }, { status: 409 });
  }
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
