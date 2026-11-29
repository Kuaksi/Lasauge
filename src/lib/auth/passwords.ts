import "server-only";
import fs from "node:fs";
import path from "node:path";
import { hash, verify } from "@node-rs/argon2";

// argon2id with OWASP-recommended parameters (m=19 MiB, t=2, p=1).
const ARGON2ID = 2;
const OPTIONS = { algorithm: ARGON2ID, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS);
}

export async function verifyPassword({ hash: digest, password }: { hash: string; password: string }): Promise<boolean> {
  try {
    return await verify(digest, password);
  } catch {
    return false;
  }
}

let common: Set<string> | null = null;
export function isCommonPassword(password: string): boolean {
  if (!common) {
    const file = path.join(process.cwd(), "data/common-passwords.txt");
    common = new Set(fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").map((l) => l.trim()).filter(Boolean) : []);
  }
  const p = password.toLowerCase();
  if (common.has(p)) return true;
  if (/^(.)\1+$/.test(p)) return true; // aaaaaaaa
  if ("0123456789abcdefghijklmnopqrstuvwxyz".includes(p) || "qwertyuiopasdfghjklzxcvbnm".includes(p)) return true;
  return false;
}
