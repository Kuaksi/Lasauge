import "server-only";
import { Pool } from "pg";
import { MAX_REBUTTALS, PROVIDER_IDS, type ProviderId, type Settings } from "./protocol";

export const DEFAULT_SETTINGS: Settings = {
  name: "Lasauge",
  personality: "",
  rules: "",
  enabled: [...PROVIDER_IDS],
  writer: "claude",
  models: {},
  rebuttals: 1,
  webSearch: true,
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
  };
}

let pool: Pool | null = null;
let ready: Promise<void> | null = null;

function db(): Pool | null {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
    ready = pool
      .query(`CREATE TABLE IF NOT EXISTS trio_settings (id INT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`)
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
