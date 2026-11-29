import { TIER_BY_ID, TRIVIA, WRONG_ANSWER, tierForShare, type Tier } from "@/lib/game/config";

/**
 * Cold-start blended rarity estimate:
 *   estimatedShare = (liveCount + K * seedPopularity) / (liveCorrectTotal + K)
 * liveCount / liveCorrectTotal include the submission being scored.
 */
export function estimatedShare(liveCount: number, liveCorrectTotal: number, seedPopularity: number, k: number = TRIVIA.priorK): number {
  const denom = liveCorrectTotal + k;
  if (denom <= 0) return 1;
  return Math.min(1, Math.max(0, (liveCount + k * seedPopularity) / denom));
}

/** Final rarity at day close uses live data only; a one-of-a-kind answer is always Mythic. */
export function finalTier(count: number, correctTotal: number): { share: number; tier: Tier } {
  if (correctTotal <= 0 || count <= 0) return { share: 0, tier: "mythic" };
  const share = count / correctTotal;
  if (count === 1) return { share, tier: "mythic" };
  return { share, tier: tierForShare(share) };
}

export function pointsFor(tier: Tier | null): number {
  return tier ? TIER_BY_ID[tier].points : WRONG_ANSWER.points;
}

/** Moving-average update of an answer's prior towards what players actually said. */
export function updatePriors(
  answers: { id: string; seedPopularity: number }[],
  counts: Map<string, number>,
  rate: number = TRIVIA.priorLearningRate,
): Map<string, number> {
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const out = new Map<string, number>();
  if (total <= 0) {
    for (const a of answers) out.set(a.id, a.seedPopularity);
    return out;
  }
  let sum = 0;
  for (const a of answers) {
    const observed = (counts.get(a.id) ?? 0) / total;
    const v = Math.max(0.0005, (1 - rate) * a.seedPopularity + rate * observed);
    out.set(a.id, v);
    sum += v;
  }
  for (const [id, v] of out) out.set(id, Math.round((v / sum) * 100000) / 100000);
  return out;
}

export function formatShare(share: number): string {
  const pct = share * 100;
  if (pct < 0.1) return "<0.1%";
  if (pct < 10) return `${pct.toFixed(1)}%`;
  return `${Math.round(pct)}%`;
}
