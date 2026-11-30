/**
 * 1v1 Arena — every tunable number lives here (see RAID_AND_PVP.md).
 */
import type { ClassId } from "@/lib/character/classes";
import tuning from "./pvp-tuning.json";

export const PVP = {
  /** all damage × (fights last ~30–60 s and nobody gets one-shot) */
  damageMult: 0.6,
  /** HP × */
  hpMult: 3,
  /** healing/shields × (keeps healers from stalemating) */
  healMult: 0.7,
  /** Renew/totem healing per turn (% max HP) and the shaman's Ancestral Guard shield (share of healing) */
  regenPct: 0.05,
  ancestralGuard: 0.15,
  /** Defend takes this share of damage */
  defendMult: 0.5,
  /** crits are capped in PvP so burst doesn't decide everything */
  critCap: 0.35,
  critMultCap: 1.75,
  /** warriors' hits cut the target's healing by this much for 2 turns (Mortal Wounds) */
  mortalWounds: 0.15,
  /** chance a slowed hero loses their turn */
  slowStumble: 0.1,
  /** ability side-effects (freeze, burn…) are rarer between heroes */
  procMult: 0.6,
  /** chance a stun lands in PvP */
  stunChance: 0.6,
  potions: 2,
  /** after this many rounds the duel goes to whoever has more HP left (as a %) */
  maxTurns: 30,
  /** hunter wolf strike (× attack) */
  wolfStrike: 0.3,
  /** damage roll ±25% (boss fights use ±10%) so duels aren't decided by a tiny stat edge */
  variance: 0.25,
};

/**
 * Per-class PvP damage multipliers at a few levels (interpolated in between), fitted by `pnpm pvp-sim --fit`
 * so every class wins about half its duels at every level. HP is never scaled per class.
 */
export function classModAt(cls: ClassId, level: number) {
  const L = tuning.levels;
  const m = tuning.dmg[cls];
  if (level <= L[0]) return { dmg: m[0], hp: 1 };
  for (let i = 1; i < L.length; i++) {
    if (level <= L[i]) {
      const t = (level - L[i - 1]) / (L[i] - L[i - 1]);
      return { dmg: m[i - 1] + (m[i] - m[i - 1]) * t, hp: 1 };
    }
  }
  return { dmg: m[m.length - 1], hp: 1 };
}

export const ARENA = {
  /** a challenge expires after this long */
  expireMs: 24 * 60 * 60 * 1000,
  startRating: 1000,
  eloK: 32,
  /** Essence per win; the first win of the day also opens a small loot chest */
  winEssence: 20,
  maxWager: 500,
  /** trivia duel */
  triviaQuestions: 5,
  triviaSeconds: 20,
  /** don't reuse questions either player saw in the last N days */
  triviaFreshDays: 30,
  /** Fair Fight: both heroes at the higher level with the same standard gear */
  fairTier: "rare" as const,
};

export const RANKS: { min: number; name: string; icon: string }[] = [
  { min: 1250, name: "Diamond", icon: "💎" },
  { min: 1100, name: "Gold", icon: "🥇" },
  { min: 950, name: "Silver", icon: "🥈" },
  { min: -Infinity, name: "Bronze", icon: "🥉" },
];
export const rankFor = (rating: number) => RANKS.find((r) => rating >= r.min)!;

/** Elo: expected score and new ratings. */
export function elo(winner: number, loser: number, k = ARENA.eloK): { winner: number; loser: number } {
  const expected = 1 / (1 + 10 ** ((loser - winner) / 400));
  const delta = Math.round(k * (1 - expected));
  return { winner: winner + delta, loser: loser - delta };
}
