/** Password gate.
 *
 * Which password works, first match wins:
 *   1. the one set in the app (Settings → Password), stored as a salted scrypt hash in Postgres;
 *   2. APP_PASSWORD from the environment;
 *   3. the built-in default, "123".
 * The session cookie is an HMAC keyed by whichever of those is in force, so changing the
 * password logs every other device out. */
import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { loadPasswordHash, savePasswordHash } from "./settings";

export const DEFAULT_PASSWORD = "123";
export const MIN_PASSWORD = 3;
export const MAX_PASSWORD = 200;
export const SESSION_COOKIE = "trio_session";
/** Cookies are capped at 400 days by browsers; a remembered device stays in for a year after its last visit. */
export const REMEMBER_SECONDS = 60 * 60 * 24 * 365;
export const REMEMBER_COOKIE = "trio_remember";
/** Cookies are https-only when the visit is over https. On a home network (http://raspberrypi.local:3000)
 * they can't be, or the browser would drop them and nobody could log in. */
export function cookieOptions(request: Request) {
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || new URL(request.url).protocol.replace(":", "");
  return { httpOnly: true, secure: proto === "https", sameSite: "lax" as const, path: "/" };
}

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

type Current = { kind: "app"; hash: string } | { kind: "env" | "default"; pw: string };

// Read on every request by the proxy, so keep it for a few seconds per server instance.
let cache: { at: number; v: Current } | null = null;
const CACHE_MS = 5_000;

async function current(fresh = false): Promise<Current> {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.v;
  const hash = await loadPasswordHash(); // throws if the database is down: nobody gets in on the default by accident
  const env = process.env.APP_PASSWORD;
  const v: Current = hash ? { kind: "app", hash } : env ? { kind: "env", pw: env } : { kind: "default", pw: DEFAULT_PASSWORD };
  cache = { at: Date.now(), v };
  return v;
}

const hmac = (key: string, msg: string) => createHmac("sha256", key).update(msg).digest("base64url");

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const signingKey = (c: Current) => (c.kind === "app" ? `app:${c.hash}` : `${c.kind}:${c.pw}`);

export async function sessionToken(fresh = false): Promise<string> {
  return hmac(signingKey(await current(fresh)), "lasauge-session-v2");
}

export async function isValidSession(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    if (same(token, await sessionToken())) return true;
    // The password may have just changed on another server instance: check the database before saying no.
    return same(token, await sessionToken(true));
  } catch (err) {
    console.error("could not check the session", err);
    return false;
  }
}

async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 32);
  return `scrypt:${salt.toString("base64url")}:${key.toString("base64url")}`;
}

async function matchesHash(pw: string, stored: string): Promise<boolean> {
  const [algo, salt, key] = stored.split(":");
  if (algo !== "scrypt" || !salt || !key) return false;
  const got = await scrypt(pw, Buffer.from(salt, "base64url"), 32);
  const want = Buffer.from(key, "base64url");
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function checkPassword(given: string): Promise<boolean> {
  const c = await current();
  if (c.kind === "app") return matchesHash(given, c.hash);
  // Compare HMACs so the comparison takes the same time whatever the lengths.
  return same(hmac("lasauge-pw", given), hmac("lasauge-pw", c.pw));
}

/** True while nobody has set a password: the app still opens with "123". */
export async function usingDefaultPassword(): Promise<boolean> {
  try {
    return (await current()).kind === "default";
  } catch {
    return false;
  }
}

/** Saves a new password. Every other device is logged out; the caller re-issues this device's cookie. */
export async function setPassword(next: string): Promise<void> {
  const hash = await hashPassword(next);
  await savePasswordHash(hash);
  cache = { at: Date.now(), v: { kind: "app", hash } };
}
