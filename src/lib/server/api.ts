import "server-only";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { auth } from "@/lib/auth/auth";
import { db } from "./db";
import { clientIp, rateLimit } from "./rate-limit";

export class HttpError extends Error {
  constructor(readonly status: number, message: string, readonly code?: string) {
    super(message);
  }
}

export function json<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export async function requireApiUser(req: Request) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) throw new HttpError(401, "Sign in first.");
  return session.user as typeof session.user & { role?: string };
}

export async function requireApiCharacter(req: Request) {
  const user = await requireApiUser(req);
  const character = await db.character.findUnique({ where: { userId: user.id } });
  if (!character) throw new HttpError(409, "Create your hero first.", "NO_CHARACTER");
  return { user, character };
}

export async function requireAdmin(req: Request) {
  const user = await requireApiUser(req);
  if (user.role !== "admin") throw new HttpError(403, "Admins only.");
  return user;
}

export async function parseBody<S extends z.ZodType>(req: Request, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "Invalid JSON body.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "));
  return parsed.data;
}

export function parseQuery<S extends z.ZodType>(req: Request, schema: S): z.infer<S> {
  const params = Object.fromEntries(new URL(req.url).searchParams);
  const parsed = schema.safeParse(params);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  return parsed.data;
}

export async function limit(req: Request, bucket: string, max: number, windowMs: number, who?: string) {
  const r = await rateLimit(`${bucket}:${who ?? clientIp(req.headers)}`, max, windowMs);
  if (!r.ok) throw new HttpError(429, "Slow down a little and try again.");
}

/** Wrap a route handler with consistent error → JSON handling. */
export function handler<A extends unknown[]>(fn: (req: Request, ...rest: A) => Promise<Response>) {
  return async (req: Request, ...rest: A): Promise<Response> => {
    try {
      return await fn(req, ...rest);
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
      console.error(e);
      return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
    }
  };
}
