/**
 * Name-only login: friends just type their name. Under the hood every name maps to a normal Better Auth
 * account with a synthetic email (`<key>@players.lasauge`) and a password derived on the server from the
 * auth secret, so sessions, cookies and everything else work exactly like email accounts.
 *
 * The same name (any capitalisation, accents or spacing) on another device opens the same account.
 * There is no password, so anyone who types your name can play as you: fine for a private friends game.
 */
import { createHmac } from "node:crypto";

export const NAME_DOMAIN = "players.lasauge";
export const NAME_MIN = 2;
export const NAME_MAX = 20;

/** "  José  Luis " → "jose-luis"; null when the name has too few usable characters. */
export function nameKey(name: string): string | null {
  const key = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return key.length >= NAME_MIN && key.length <= NAME_MAX + 8 ? key : null;
}

export const nameEmail = (key: string) => `${key}@${NAME_DOMAIN}`;
export const isNameAccount = (email: string) => email.endsWith(`@${NAME_DOMAIN}`);

export function namePassword(key: string): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");
  return createHmac("sha256", secret).update(`name-login:${key}`).digest("hex");
}
