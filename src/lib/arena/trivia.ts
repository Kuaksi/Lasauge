/**
 * Trivia Duel rules (pure). Each round: a correct answer beats a wrong one; between two correct answers the
 * rarer one wins (higher tier, then fewer all-time picks); same rarity → the faster answer wins.
 */
import { ANSWER_TIERS, type Tier } from "@/lib/game/config";

export interface DuelAnswer {
  index: number;
  raw: string | null;
  answer: string | null;
  answerId: string | null;
  tier: Tier | null;
  /** ms from the question appearing to the correct answer (or the timeout) */
  ms: number;
}

const rank = (t: Tier | null) => (t ? ANSWER_TIERS.indexOf(t as (typeof ANSWER_TIERS)[number]) : -1);

/** -1 = a wins, 1 = b wins, 0 = tie. `picks` = all-time times each answer was given (lower = rarer). */
export function compareRound(a: DuelAnswer | undefined, b: DuelAnswer | undefined, picks: Record<string, number> = {}): -1 | 0 | 1 {
  const ra = rank(a?.tier ?? null), rb = rank(b?.tier ?? null);
  if (ra < 0 && rb < 0) return 0;
  if (ra !== rb) return ra > rb ? -1 : 1;
  const pa = picks[a!.answerId ?? ""] ?? 0, pb = picks[b!.answerId ?? ""] ?? 0;
  if (pa !== pb) return pa < pb ? -1 : 1;
  if (a!.ms !== b!.ms) return a!.ms < b!.ms ? -1 : 1;
  return 0;
}

/** Best of 5: most rounds; a tie goes to the faster total time on correct answers. */
export function triviaWinner(a: DuelAnswer[], b: DuelAnswer[], rounds: number, picks: Record<string, number> = {}) {
  let sa = 0, sb = 0;
  const results: (-1 | 0 | 1)[] = [];
  for (let i = 0; i < rounds; i++) {
    const r = compareRound(a.find((x) => x.index === i), b.find((x) => x.index === i), picks);
    results.push(r);
    if (r < 0) sa++;
    else if (r > 0) sb++;
  }
  let winner: "a" | "b" | null = sa > sb ? "a" : sb > sa ? "b" : null;
  if (!winner) {
    const ta = a.filter((x) => x.tier).reduce((t, x) => t + x.ms, 0), tb = b.filter((x) => x.tier).reduce((t, x) => t + x.ms, 0);
    winner = ta === tb ? null : ta < tb ? "a" : "b";
  }
  return { scoreA: sa, scoreB: sb, results, winner };
}
