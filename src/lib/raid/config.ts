/**
 * Weekly party raid — every tunable number lives here (see RAID_AND_PVP.md).
 *
 * Every Monday at the daily reset (midnight America/New_York) a raid boss appears with ONE shared HP bar for
 * the whole group. Players chip away with raid fights (3 per day, 15 turns each) and trivia strikes (correct
 * daily answers). Kill it before Sunday midnight and everyone who helped gets loot.
 */
import type { ClassId } from "@/lib/character/classes";
import type { BossMechanic, MonsterDef } from "@/lib/combat/stages";
import type { Tier } from "@/lib/game/config";

export const RAID = {
  fightsPerDay: 3,
  /** a raid fight lasts this many turns (or until the hero falls) */
  turnLimit: 15,
  /** players who played in the last N days count as active for HP scaling */
  activeDays: 14,
  /**
   * Shared HP = Σ over active players of (expected damage per day) × killDays × participation.
   * Expected damage per day = fightsPerDay fights + the trivia strikes of an average day.
   * killDays 5.3 ⇒ the group kills it around Friday–Saturday if most of us play daily.
   */
  killDays: 5.3,
  participation: 0.85,
  /** an average day's trivia strikes, in "fights" worth of damage (see TRIVIA_STRIKE) */
  triviaFightsPerDay: 1.3,
  /** minimum HP so a tiny group still has a real fight */
  minHp: 50_000,
  /** support skills last this long (ms) and each player may cast theirs once per this cooldown */
  supportMs: 2 * 60 * 60 * 1000,
  supportCooldownMs: 2 * 60 * 60 * 1000,
  /** loot eligibility */
  minDamageShare: 0.02,
  minSupportCasts: 3,
  /** chance at the boss's exclusive cosmetic title, per eligible player */
  exclusiveChance: 0.1,
  /**
   * Special drop (a Mythic item or the raid boss as a pet) for every eligible player when the boss dies:
   * chance = base + top × (your damage ÷ the top damage) — 40% for the top damage dealer, 5% minimum.
   */
  specialBase: 0.05,
  specialTop: 0.35,
} as const;

/** Trivia strike damage per correct daily answer, as a fraction of one average raid fight. */
export const TRIVIA_STRIKE: Record<Tier, number> = {
  common: 0.08,
  uncommon: 0.12,
  rare: 0.2,
  epic: 0.35,
  legendary: 0.6,
  mythic: 1.1,
  lasauge: 2,
};

export interface RaidBossDef {
  id: string;
  name: string;
  sprite: string;
  /** fallback sprite until the raid art exists */
  fallbackSprite: string;
  mechanic: BossMechanic;
  intro: string;
  taunt: string;
  /** exclusive cosmetic title */
  exclusive: string;
  /** zone background used for the arena */
  zone: number;
  monster: Pick<MonsterDef, "hpMult" | "atkMult" | "armorMult" | "interval" | "magic">;
}

export const RAID_BOSSES: RaidBossDef[] = [
  { id: "lagspike", name: "Lord Lagspike", sprite: "raid-lagspike", fallbackSprite: "wyrm-lag", mechanic: "breath", intro: "Lord Lagspike rises from a field of frozen frames. Watch for his LAG BREATH!", taunt: "Lord Lagspike laughs at 999 ping and vanishes into the buffer.", exclusive: "Lagspike Breaker", zone: 3, monster: { hpMult: 1, atkMult: 1.1, armorMult: 1.1, interval: 16 } },
  { id: "patchlich", name: "The Patch Note Lich", sprite: "raid-patchlich", fallbackSprite: "lich-patch", mechanic: "weakness", intro: "The Patch Note Lich rewrites the rules mid-fight — match its weakness!", taunt: "The Lich patches itself to full health and teleports away. 'Working as intended.'", exclusive: "Patch Reverter", zone: 5, monster: { hpMult: 1, atkMult: 1.15, armorMult: 1, interval: 15, magic: true } },
  { id: "mimic", name: "Mega Mimic", sprite: "raid-mimic", fallbackSprite: "slime-king", mechanic: "enrage", intro: "That's not a treasure chest. MEGA MIMIC bites back!", taunt: "Mega Mimic snaps its lid shut and waddles off with the loot.", exclusive: "Chest Opener", zone: 1, monster: { hpMult: 1, atkMult: 1.2, armorMult: 0.9, interval: 14 } },
  { id: "respawn", name: "The Final Respawn", sprite: "raid-respawn", fallbackSprite: "humanoid-champion", mechanic: "root", intro: "The Final Respawn never stays down for long. It ROOTS you in place!", taunt: "The Final Respawn respawns somewhere far away. See you next week.", exclusive: "Respawn Denier", zone: 4, monster: { hpMult: 1, atkMult: 1.25, armorMult: 1.2, interval: 16 } },
];

/** Phases by remaining shared HP: ≥75%, 50–75%, 25–50%, <25%. */
export interface RaidPhase {
  name: string;
  /** what everyone sees */
  modifier: string;
  /** boss attack × */
  bossAtk: number;
  /** hero damage × */
  heroDmg: number;
  /** extra crit damage for heroes */
  critMult: number;
}
export const RAID_PHASES: RaidPhase[] = [
  { name: "Phase 1", modifier: "The boss sizes you up.", bossAtk: 1, heroDmg: 1, critMult: 0 },
  { name: "Phase 2 · Frenzy", modifier: "Frenzy: the boss attacks 15% harder.", bossAtk: 1.15, heroDmg: 1, critMult: 0 },
  { name: "Phase 3 · Enraged", modifier: "Enraged: the boss hits 30% harder, but takes 20% more damage from crits.", bossAtk: 1.3, heroDmg: 1, critMult: 0.3 },
  { name: "Phase 4 · Desperate", modifier: "Desperate: the boss hits 50% harder, but takes 25% more damage.", bossAtk: 1.5, heroDmg: 1.25, critMult: 0.3 },
];
export function phaseFor(hp: number, maxHp: number): number {
  const f = maxHp > 0 ? hp / maxHp : 0;
  return f > 0.75 ? 0 : f > 0.5 ? 1 : f > 0.25 ? 2 : 3;
}

/** Raid-only class support skills: help every raider for 2 hours. Different classes stack; the same one doesn't. */
export type SupportKind = "banner" | "totem" | "mark" | "expose" | "overload";
export const SUPPORT: Record<ClassId, { kind: SupportKind; name: string; icon: string; desc: string }> = {
  warrior: { kind: "banner", name: "Rallying Banner", icon: "🚩", desc: "Raiders take 25% less damage." },
  shaman: { kind: "totem", name: "Totem of Fury", icon: "🗿", desc: "Raiders deal +15% damage." },
  hunter: { kind: "mark", name: "Hunter's Mark", icon: "🎯", desc: "The boss takes +10% damage from all sources (trivia strikes too)." },
  rogue: { kind: "expose", name: "Expose Weakness", icon: "🩸", desc: "Raiders get +10% crit chance." },
  wizard: { kind: "overload", name: "Arcane Overload", icon: "🔮", desc: "Raiders' skills recharge 20% faster." },
};
export const SUPPORT_BY_KIND: Record<SupportKind, (typeof SUPPORT)[ClassId]> = Object.fromEntries(Object.values(SUPPORT).map((s) => [s.kind, s])) as never;

/** Loot tier by the weekday the boss died (0 = Monday). Mon–Wed: legendary chance; Thu–Fri: epic; Sat–Sun: rare. */
export function lootTier(weekday: number, rand: () => number = Math.random): Tier {
  if (weekday <= 2) return rand() < 0.4 ? "legendary" : "epic";
  if (weekday <= 4) return "epic";
  return "rare";
}

export function bossForWeek(weekKey: string): RaidBossDef {
  // weeks since an arbitrary Monday, rotating through the bosses
  const days = Math.round((Date.parse(`${weekKey}T12:00:00Z`) - Date.parse("2026-11-30T12:00:00Z")) / 86_400_000);
  const week = Math.floor(days / 7);
  return RAID_BOSSES[((week % RAID_BOSSES.length) + RAID_BOSSES.length) % RAID_BOSSES.length];
}

/** Chance at the special raid drop for a player who dealt `damage` when the top dealer did `top`. */
export function specialDropChance(damage: number, top: number) {
  return RAID.specialBase + RAID.specialTop * (top > 0 ? Math.min(1, damage / top) : 0);
}

/** Everyone who takes part in a week's raid (any damage or support cast) earns this title. */
export const raiderTitle = (boss: Pick<RaidBossDef, "name">) => `${boss.name.replace(/^The /, "")} Raider`;
