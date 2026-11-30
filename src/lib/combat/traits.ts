/**
 * Class identities (on top of each class's passive):
 *   Warrior — tank: takes 15% less damage and has +10% max HP.
 *   Wizard  — effects: spell side-effects (freeze, burn, curse, blind…) are 60% more likely.
 *   Hunter  — evasive: 12% chance to dodge any attack; arrows ignore 30% of armor.
 *   Rogue   — evasive: 15% chance to dodge any attack.
 *   Shaman  — Static Shock: damaging spells have a 15% chance to stun.
 * Stuns and freezes are harder to land on higher-level bosses (`controlChance`).
 */
import type { ClassId } from "@/lib/character/classes";

export interface ClassTrait {
  name: string;
  desc: string;
  /** chance to dodge an incoming attack */
  dodge: number;
  /** damage taken × */
  damageTaken: number;
  /** max HP bonus */
  hpPct: number;
  /** ability side-effect chance × */
  procMult: number;
  /** chance a damaging ability also stuns */
  shock: number;
  /** share of the target's armor ignored */
  armorPen: number;
}

export const CLASS_TRAITS: Record<ClassId, ClassTrait> = {
  warrior: { name: "Iron Skin", desc: "Takes 15% less damage and has +10% max HP.", dodge: 0, damageTaken: 0.85, hpPct: 0.1, procMult: 1, shock: 0, armorPen: 0 },
  wizard: { name: "Elementalist", desc: "Spell effects (freeze, burn, curse, blind) are 60% more likely.", dodge: 0, damageTaken: 1, hpPct: 0, procMult: 1.6, shock: 0, armorPen: 0 },
  hunter: { name: "Evasion", desc: "12% chance to dodge any attack; arrows ignore 30% of armor.", dodge: 0.12, damageTaken: 1, hpPct: 0, procMult: 1, shock: 0, armorPen: 0.3 },
  rogue: { name: "Shadow Reflexes", desc: "15% chance to dodge any attack.", dodge: 0.15, damageTaken: 1, hpPct: 0, procMult: 1, shock: 0, armorPen: 0 },
  shaman: { name: "Static Shock", desc: "Damaging spells have a 15% chance to stun.", dodge: 0, damageTaken: 1, hpPct: 0, procMult: 1, shock: 0.15, armorPen: 0 },
};

/**
 * Chance a stun/freeze lands on an enemy: full on low levels, about half by level 20, a third by level 40.
 * Arch-bosses resist a little more.
 */
export function controlChance(level: number, archBoss = false): number {
  return Math.min(1, (20 / (20 + Math.max(0, level - 1))) * (archBoss ? 0.75 : 1));
}
