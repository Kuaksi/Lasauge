import { describe, expect, it } from "vitest";
import { ARENA, elo, rankFor } from "./config";
import { compareRound, triviaWinner, type DuelAnswer } from "./trivia";

const ans = (index: number, tier: DuelAnswer["tier"], ms: number, answerId = `a${index}${tier}`): DuelAnswer => ({ index, raw: "x", answer: "x", answerId: tier ? answerId : null, tier, ms });

describe("trivia duel rules", () => {
  it("correct beats wrong, rarer beats commoner, faster breaks ties", () => {
    expect(compareRound(ans(0, "common", 9000), ans(0, null, 100))).toBe(-1);
    expect(compareRound(ans(0, "common", 100), ans(0, "rare", 9000))).toBe(1);
    expect(compareRound(ans(0, "rare", 3000, "x"), ans(0, "rare", 2000, "y"))).toBe(1);
    expect(compareRound(ans(0, "rare", 3000, "x"), ans(0, "rare", 2000, "y"), { x: 1, y: 50 })).toBe(-1);
    expect(compareRound(ans(0, null, 1), ans(0, null, 2))).toBe(0);
  });
  it("best of 5", () => {
    const a = [ans(0, "epic", 1), ans(1, "common", 1), ans(2, null, 1), ans(3, "rare", 1), ans(4, null, 1)];
    const b = [ans(0, "rare", 1), ans(1, "rare", 1), ans(2, "common", 1), ans(3, "common", 1), ans(4, null, 1)];
    expect(triviaWinner(a, b, 5)).toMatchObject({ scoreA: 2, scoreB: 2 });
    expect(triviaWinner([...a.slice(0, 4), ans(4, "mythic", 5)], b, 5).winner).toBe("a");
  });
});

describe("arena ratings", () => {
  it("Elo moves more for upsets and ranks by rating", () => {
    const even = elo(1000, 1000);
    expect(even.winner).toBe(1000 + ARENA.eloK / 2);
    expect(elo(900, 1100).winner - 900).toBeGreaterThan(even.winner - 1000);
    expect(rankFor(1000).name).toBe("Silver");
    expect(rankFor(1300).name).toBe("Diamond");
    expect(rankFor(800).name).toBe("Bronze");
  });
});
