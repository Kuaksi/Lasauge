import type { Tier } from "./config";

/**
 * Daily blessings: a correct daily answer has a chance to bless the hero for the rest of the day
 * (until the midnight reset). Rarer answers have a better chance and a stronger blessing.
 * Blessings of the same kind don't stack — the strongest one counts.
 */
export type BlessingKind = "might" | "vigor" | "fortune";
export interface Blessing { kind: BlessingKind; pct: number }

export const BLESSING_INFO: Record<BlessingKind, { name: string; icon: string; what: string }> = {
  might: { name: "Blessing of Might", icon: "⚔", what: "damage" },
  vigor: { name: "Blessing of Vigor", icon: "❤", what: "max HP" },
  fortune: { name: "Blessing of Fortune", icon: "🪙", what: "battle XP, gold and Essence" },
};

/** chance (0–1) and strength (+%) by answer rarity */
export const BLESSING_TABLE: Record<Tier, { chance: number; pct: number }> = {
  common: { chance: 0.08, pct: 0.05 },
  uncommon: { chance: 0.12, pct: 0.08 },
  rare: { chance: 0.18, pct: 0.12 },
  epic: { chance: 0.28, pct: 0.18 },
  legendary: { chance: 0.45, pct: 0.25 },
  mythic: { chance: 0.65, pct: 0.35 },
  lasauge: { chance: 1, pct: 0.5 },
};

const KINDS: BlessingKind[] = ["might", "vigor", "fortune"];

export function rollBlessing(tier: Tier, rand: () => number = Math.random): Blessing | null {
  const row = BLESSING_TABLE[tier];
  if (rand() >= row.chance) return null;
  return { kind: KINDS[Math.floor(rand() * KINDS.length)], pct: row.pct };
}

/** Today's blessings from the stored value (anything from another day is ignored). */
export function blessingsFor(raw: unknown, dayKey: string): Blessing[] {
  if (!raw || typeof raw !== "object") return [];
  const r = raw as { day?: unknown; list?: unknown };
  if (r.day !== dayKey || !Array.isArray(r.list)) return [];
  return r.list.filter((b): b is Blessing => !!b && typeof b === "object" && KINDS.includes((b as Blessing).kind) && typeof (b as Blessing).pct === "number");
}

/** Add a blessing, keeping only the strongest of each kind. */
export function addBlessing(raw: unknown, dayKey: string, b: Blessing): { day: string; list: Blessing[] } {
  const list = blessingsFor(raw, dayKey).filter((x) => x.kind !== b.kind || x.pct > b.pct);
  if (!list.some((x) => x.kind === b.kind)) list.push(b);
  return { day: dayKey, list };
}

export const blessingPct = (list: Blessing[], kind: BlessingKind) => Math.max(0, ...list.filter((b) => b.kind === kind).map((b) => b.pct));

/** Pet capture chance after a win: ~55% on the first stage, falling to ~6% on the last; bosses are half as likely. */
export function captureChance(stageId: number, isBoss: boolean): number {
  const base = Math.max(0.06, 0.55 - (stageId - 1) * 0.01);
  return isBoss ? base / 2 : base;
}
