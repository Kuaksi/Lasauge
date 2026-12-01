import { describe, expect, it } from "vitest";
import { TIER_DEFS, tierForShare } from "@/lib/game/config";
import { estimatedShare, finalTier, formatShare, pointsFor, updatePriors } from "./scoring";

describe("tier thresholds", () => {
  it("maps shares to the six tiers", () => {
    expect(tierForShare(0.005)).toBe("mythic");
    expect(tierForShare(0.01)).toBe("legendary");
    expect(tierForShare(0.029)).toBe("legendary");
    expect(tierForShare(0.03)).toBe("epic");
    expect(tierForShare(0.079)).toBe("epic");
    expect(tierForShare(0.08)).toBe("rare");
    expect(tierForShare(0.149)).toBe("rare");
    expect(tierForShare(0.15)).toBe("uncommon");
    expect(tierForShare(0.299)).toBe("uncommon");
    expect(tierForShare(0.3)).toBe("common");
    expect(tierForShare(1)).toBe("common");
  });
  it("awards 100/75/50/35/20/10 points and 0 for wrong", () => {
    expect(TIER_DEFS.filter((t) => t.id !== "lasauge").map((t) => pointsFor(t.id))).toEqual([100, 75, 50, 35, 20, 10]);
    expect(pointsFor(null)).toBe(0);
  });
});

describe("estimatedShare (cold start blend)", () => {
  it("uses the prior when there is no live data", () => {
    expect(estimatedShare(0, 0, 0.18)).toBeCloseTo(0.18);
  });
  it("blends the first live answer with the prior", () => {
    // first ever correct answer, a deep cut with prior 0.5%
    expect(estimatedShare(1, 1, 0.005, 50)).toBeCloseTo((1 + 0.25) / 51);
  });
  it("converges to live data as submissions grow", () => {
    const s = estimatedShare(100, 10_000, 0.5, 50);
    expect(s).toBeCloseTo((100 + 25) / 10_050);
    expect(tierForShare(s)).toBe("legendary");
  });
  it("is clamped to [0, 1]", () => {
    expect(estimatedShare(10, 5, 1, 0)).toBe(1);
  });
});

describe("finalTier", () => {
  it("makes unique answers Mythic", () => {
    expect(finalTier(1, 3).tier).toBe("mythic");
  });
  it("uses live shares otherwise", () => {
    expect(finalTier(50, 100).tier).toBe("common");
    expect(finalTier(20, 100).tier).toBe("uncommon");
    expect(finalTier(5, 100).tier).toBe("epic");
    expect(finalTier(2, 100).tier).toBe("legendary");
    expect(finalTier(5, 1000).tier).toBe("mythic");
  });
});

describe("updatePriors", () => {
  it("moves priors toward observed shares and renormalizes", () => {
    const answers = [{ id: "a", seedPopularity: 0.5 }, { id: "b", seedPopularity: 0.5 }];
    const out = updatePriors(answers, new Map([["a", 90], ["b", 10]]), 0.2);
    expect(out.get("a")!).toBeCloseTo(0.58, 2);
    expect(out.get("b")!).toBeCloseTo(0.42, 2);
    expect(out.get("a")! + out.get("b")!).toBeCloseTo(1, 4);
  });
  it("leaves priors alone with no data", () => {
    const out = updatePriors([{ id: "a", seedPopularity: 0.3 }], new Map());
    expect(out.get("a")).toBe(0.3);
  });
});

describe("formatShare", () => {
  it("formats percentages", () => {
    expect(formatShare(0.0004)).toBe("<0.1%");
    expect(formatShare(0.034)).toBe("3.4%");
    expect(formatShare(0.42)).toBe("42%");
  });
});

import { ANSWER_TIERS as TIERS, DROP_TABLE, LASAUGE_CHANCE, rollBonusDropTier, rollDropTier } from "@/lib/game/config";

describe("gear drop table", () => {
  it("each row sums to 100", () => {
    for (const t of TIERS) expect(Object.values(DROP_TABLE[t]).reduce((a, b) => a + b, 0)).toBeCloseTo(100);
  });
  it("keeps Mythic gear rare except from Mythic answers, and rewards rarer answers", () => {
    expect(DROP_TABLE.common.mythic + DROP_TABLE.uncommon.mythic + DROP_TABLE.rare.mythic).toBe(0);
    for (const t of TIERS) if (t !== "mythic") expect(DROP_TABLE[t].mythic).toBeLessThanOrEqual(3);
    for (const t of TIERS) expect(Object.values(DROP_TABLE[t]).reduce((a, b) => a + b, 0)).toBeCloseTo(100);
    const hi = (t: (typeof TIERS)[number]) => DROP_TABLE[t].legendary + DROP_TABLE[t].mythic;
    for (let i = 1; i < TIERS.length; i++) expect(hi(TIERS[i])).toBeGreaterThanOrEqual(hi(TIERS[i - 1]));
  });
  it("rolls LASAUGE! from 0.000001% (Common) to 0.01% (Mythic)", () => {
    expect(LASAUGE_CHANCE.common).toBeCloseTo(1e-8, 12);
    expect(LASAUGE_CHANCE.mythic).toBeCloseTo(1e-4, 8);
    for (let i = 1; i < TIERS.length; i++) expect(LASAUGE_CHANCE[TIERS[i]]).toBeGreaterThan(LASAUGE_CHANCE[TIERS[i - 1]]);
    expect(rollDropTier("mythic", () => 0)).toBe("lasauge");
  });
  it("a Mythic answer never gives Common, Uncommon or Rare gear (bonus questions too)", () => {
    expect(DROP_TABLE.mythic.common + DROP_TABLE.mythic.uncommon + DROP_TABLE.mythic.rare).toBe(0);
    let s = 7;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 5000; i++) {
      expect(["common", "uncommon", "rare"]).not.toContain(rollDropTier("mythic", rand));
      expect(["common", "uncommon", "rare"]).not.toContain(rollBonusDropTier("mythic", rand));
    }
  });
  it("rolls follow the table", () => {
    let s = 42;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const n = 20000;
    let mythic = 0;
    for (let i = 0; i < n; i++) if (rollDropTier("mythic", rand) === "mythic") mythic++;
    expect(mythic / n).toBeGreaterThan(0.19);
    expect(mythic / n).toBeLessThan(0.25);
    for (let i = 0; i < 2000; i++) expect(rollDropTier("common", rand)).not.toBe("mythic");
  });
});
