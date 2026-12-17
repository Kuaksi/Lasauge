import "server-only";
import { Pool } from "pg";
import { ART_KEYS, DEFAULT_IMAGE_MODEL, MAX_REBUTTALS, PROVIDER_IDS, type ArtKey, type ProviderId, type Settings } from "./protocol";

export const DEFAULT_SETTINGS: Settings = {
  name: "Lasauge",
  personality: "",
  rules: "",
  enabled: [...PROVIDER_IDS],
  writer: "claude",
  models: {},
  rebuttals: 1,
  webSearch: true,
  imageModel: DEFAULT_IMAGE_MODEL,
  art: {},
};

const LIMITS = { name: 40, personality: 4000, rules: 8000, model: 120 };

/** Cleans anything that comes from the browser or the database into valid settings. */
export function sanitize(input: unknown): Settings {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const str = (v: unknown, max: number, fallback: string) => (typeof v === "string" ? v.slice(0, max) : fallback);
  const isId = (v: unknown): v is ProviderId => typeof v === "string" && (PROVIDER_IDS as readonly string[]).includes(v);
  const models: Settings["models"] = {};
  if (o.models && typeof o.models === "object") {
    for (const [k, v] of Object.entries(o.models)) {
      if (isId(k) && typeof v === "string" && v.trim()) models[k] = v.trim().slice(0, LIMITS.model);
    }
  }
  const n = Number(o.rebuttals);
  return {
    name: str(o.name, LIMITS.name, DEFAULT_SETTINGS.name).trim() || DEFAULT_SETTINGS.name,
    personality: str(o.personality, LIMITS.personality, ""),
    rules: str(o.rules, LIMITS.rules, ""),
    enabled: Array.isArray(o.enabled) ? PROVIDER_IDS.filter((id) => (o.enabled as unknown[]).includes(id)) : DEFAULT_SETTINGS.enabled,
    writer: isId(o.writer) ? o.writer : DEFAULT_SETTINGS.writer,
    models,
    rebuttals: Number.isInteger(n) ? Math.min(Math.max(n, 0), MAX_REBUTTALS) : DEFAULT_SETTINGS.rebuttals,
    webSearch: typeof o.webSearch === "boolean" ? o.webSearch : DEFAULT_SETTINGS.webSearch,
    imageModel: str(o.imageModel, LIMITS.model, "").trim() || DEFAULT_IMAGE_MODEL,
    art: cleanArt(o.art),
  };
}

function cleanArt(v: unknown): Settings["art"] {
  const out: Settings["art"] = {};
  if (v && typeof v === "object") {
    for (const [k, n] of Object.entries(v)) {
      if ((ART_KEYS as readonly string[]).includes(k) && typeof n === "number" && Number.isFinite(n)) out[k as ArtKey] = n;
    }
  }
  return out;
}

let pool: Pool | null = null;
let ready: Promise<void> | null = null;

function db(): Pool | null {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
    ready = pool
      .query(
        `CREATE TABLE IF NOT EXISTS trio_settings (id INT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
         CREATE TABLE IF NOT EXISTS trio_art (key TEXT PRIMARY KEY, mime TEXT NOT NULL, data BYTEA NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
         CREATE TABLE IF NOT EXISTS trio_images (id UUID PRIMARY KEY, mime TEXT NOT NULL, data BYTEA NOT NULL, prompt TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
         CREATE TABLE IF NOT EXISTS trio_auth (id INT PRIMARY KEY, hash TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now());`,
      )
      .then(() => undefined);
    ready.catch(() => {
      pool = null;
      ready = null;
    });
  }
  return pool;
}

export const canSave = () => Boolean(process.env.DATABASE_URL);

export async function loadSettings(): Promise<Settings> {
  const p = db();
  if (!p) return DEFAULT_SETTINGS;
  try {
    await ready;
    const r = await p.query<{ data: unknown }>("SELECT data FROM trio_settings WHERE id = 1");
    return r.rows[0] ? sanitize(r.rows[0].data) : DEFAULT_SETTINGS;
  } catch (err) {
    console.error("could not load settings", err);
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(s: Settings): Promise<void> {
  const p = db();
  if (!p) throw new Error("DATABASE_URL isn't set, so settings can't be saved.");
  await ready;
  await p.query(
    `INSERT INTO trio_settings (id, data, updated_at) VALUES (1, $1, now())
     ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [JSON.stringify(s)],
  );
}

async function q<T extends object>(sql: string, args: unknown[]): Promise<T[]> {
  const p = db();
  if (!p) throw new Error("DATABASE_URL isn't set, so pictures can't be saved.");
  await ready;
  return (await p.query(sql, args)).rows as T[];
}

/** Saves a character picture and records its new version in Settings. Returns the version. */
export async function saveArt(key: ArtKey, mime: string, data: Uint8Array): Promise<number> {
  await q(
    `INSERT INTO trio_art (key, mime, data, updated_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (key) DO UPDATE SET mime = EXCLUDED.mime, data = EXCLUDED.data, updated_at = now()`,
    [key, mime, Buffer.from(data)],
  );
  const v = Date.now();
  const s = await loadSettings();
  await saveSettings({ ...s, art: { ...s.art, [key]: v } });
  return v;
}

export async function loadArt(key: ArtKey): Promise<{ mime: string; data: Buffer } | null> {
  const rows = await q<{ mime: string; data: Buffer }>("SELECT mime, data FROM trio_art WHERE key = $1", [key]);
  return rows[0] ?? null;
}

export async function resetArt(keys: ArtKey[]): Promise<void> {
  await q("DELETE FROM trio_art WHERE key = ANY($1)", [keys]);
  const s = await loadSettings();
  const art = { ...s.art };
  for (const k of keys) delete art[k];
  await saveSettings({ ...s, art });
}

export async function saveImage(id: string, mime: string, data: Uint8Array, prompt: string): Promise<void> {
  await q("INSERT INTO trio_images (id, mime, data, prompt) VALUES ($1, $2, $3, $4)", [id, mime, Buffer.from(data), prompt.slice(0, 2000)]);
}

export async function loadImage(id: string): Promise<{ mime: string; data: Buffer } | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const rows = await q<{ mime: string; data: Buffer }>("SELECT mime, data FROM trio_images WHERE id = $1", [id]);
  return rows[0] ?? null;
}

/** The password set in the app (a salted scrypt hash), or null if none was set.
 * Throws if the database can't be read, so a hiccup never falls back to the default password. */
export async function loadPasswordHash(): Promise<string | null> {
  if (!db()) return null;
  const rows = await q<{ hash: string }>("SELECT hash FROM trio_auth WHERE id = 1", []);
  return rows[0]?.hash ?? null;
}

export async function savePasswordHash(hash: string): Promise<void> {
  await q(
    `INSERT INTO trio_auth (id, hash, updated_at) VALUES (1, $1, now())
     ON CONFLICT (id) DO UPDATE SET hash = EXCLUDED.hash, updated_at = now()`,
    [hash],
  );
}
