/**
 * Derived combat stats — the single source of truth for both the UI and the battle engine.
 *   HP     = 100 + STA × 10 + level × 15
 *   MP     = 50 + (INT + SPI) × 2 + level × 3
 *   Attack = weapon damage + primary stat × 1.5
 *   Damage reduction = Armor / (Armor + 50 × attackerLevel + 200)
 *   Crit chance = 5% + Crit stat; crit damage = 150%
 *   Haste reduces cooldowns and auto-attack time: time / (1 + haste%)
 */
import { CLASSES, type ClassId, type PrimaryStat } from "@/lib/character/classes";
import type { ItemStats } from "@/lib/gear/items";

export interface BaseStats { str: number; agi: number; int: number; spi: number; sta: number; armor: number; crit: number; haste: number; attack: number }

/** Per-level base stat growth by class (level 1 values = growth × 1 + base). */
const GROWTH: Record<ClassId, { base: BaseStats; per: Partial<BaseStats> }> = {
  wizard: { base: { str: 3, agi: 4, int: 10, spi: 6, sta: 5, armor: 4, crit: 2, haste: 0, attack: 4 }, per: { int: 2.2, spi: 0.8, sta: 0.9, agi: 0.4, str: 0.3 } },
  rogue: { base: { str: 4, agi: 10, int: 3, spi: 3, sta: 7, armor: 8, crit: 5, haste: 0, attack: 5 }, per: { agi: 2.2, sta: 1.1, str: 0.5, int: 0.2, spi: 0.2 } },
  warrior: { base: { str: 10, agi: 4, int: 2, spi: 3, sta: 12, armor: 18, crit: 0, haste: 0, attack: 5 }, per: { str: 2.0, sta: 1.7, agi: 0.4, armor: 1.5 } },
  shaman: { base: { str: 4, agi: 3, int: 6, spi: 10, sta: 8, armor: 8, crit: 1, haste: 0, attack: 4 }, per: { spi: 2.1, int: 0.8, sta: 1.2, str: 0.3 } },
  hunter: { base: { str: 4, agi: 9, int: 3, spi: 4, sta: 8, armor: 8, crit: 3, haste: 0, attack: 6 }, per: { agi: 2.0, sta: 1.2, str: 0.4, spi: 0.3 } },
};

export function baseStatsFor(cls: ClassId, level: number): BaseStats {
  const g = GROWTH[cls];
  const out = { ...g.base };
  for (const [k, v] of Object.entries(g.per)) out[k as keyof BaseStats] += (v as number) * (level - 1);
  for (const k of Object.keys(out) as (keyof BaseStats)[]) out[k] = Math.round(out[k] * 10) / 10;
  return out;
}

export interface CombatStats {
  level: number;
  primary: PrimaryStat;
  totals: BaseStats;
  hp: number;
  mp: number;
  attack: number;
  critChance: number;
  critMult: number;
  hastePct: number;
  armor: number;
  power: number;
}

/** Combine class/level base stats, gear and talent bonuses into combat numbers. */
export function deriveStats(cls: ClassId, level: number, gear: ItemStats, talent: Partial<BaseStats> & { hpPct?: number; attackPct?: number; armorPct?: number; critMult?: number; mpPct?: number } = {}): CombatStats {
  const base = baseStatsFor(cls, level);
  const totals = { ...base };
  for (const k of Object.keys(totals) as (keyof BaseStats)[]) totals[k] = Math.round((totals[k] + (gear[k] ?? 0) + (talent[k] ?? 0)) * 10) / 10;
  const primary = CLASSES[cls].primary;
  const hp = Math.round((100 + totals.sta * 10 + level * 15) * (1 + (talent.hpPct ?? 0)));
  const mp = Math.round((50 + (totals.int + totals.spi) * 2 + level * 3) * (1 + (talent.mpPct ?? 0)));
  const attack = Math.round((totals.attack + totals[primary] * 1.5) * (1 + (talent.attackPct ?? 0)));
  const critChance = Math.min(0.75, 0.05 + totals.crit / 100);
  const hastePct = Math.min(1.5, totals.haste / 100);
  totals.armor = Math.round(totals.armor * (1 + (talent.armorPct ?? 0)) * 10) / 10;
  return {
    level,
    primary,
    totals,
    hp,
    mp,
    attack,
    critChance,
    critMult: 1.5 + (talent.critMult ?? 0),
    hastePct,
    armor: totals.armor,
    power: Math.round(hp / 6 + attack * 2.2 + totals.armor * 0.5 + critChance * 120 + hastePct * 150),
  };
}

export function damageReduction(armor: number, attackerLevel: number): number {
  return armor / (armor + 50 * attackerLevel + 200);
}
