/** Password gate. The session cookie holds an HMAC of a fixed label, keyed by APP_PASSWORD,
 * so changing the password logs everyone out. Uses Web Crypto so it runs in the proxy too. */
export const SESSION_COOKIE = "trio_session";
/** Cookies are capped at 400 days by browsers; a remembered device stays in for a year after its last visit. */
export const REMEMBER_SECONDS = 60 * 60 * 24 * 365;
export const REMEMBER_COOKIE = "trio_remember";
export const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

const enc = new TextEncoder();

async function hmac(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return Buffer.from(sig).toString("base64url");
}

function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function sessionToken(): Promise<string | null> {
  const pw = process.env.APP_PASSWORD;
  return pw ? hmac(pw, "trio-session-v1") : null;
}

export async function isValidSession(token: string | undefined): Promise<boolean> {
  const expected = await sessionToken();
  return Boolean(token && expected && same(token, expected));
}

export async function checkPassword(given: string): Promise<boolean> {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return false;
  // Compare HMACs so the comparison takes the same time whatever the lengths.
  return same(await hmac("trio-pw", given), await hmac("trio-pw", pw));
}
