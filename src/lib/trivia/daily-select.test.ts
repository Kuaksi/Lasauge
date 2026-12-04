import { describe, expect, it } from "vitest";
import { TRIVIA_SLOTS as SLOTS } from "@/lib/game/config";
import { gradeBandsFor, selectDailyQuestions, slotOrderFor, type Candidate } from "./daily-select";

const cats = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
const pool: Candidate[] = Array.from({ length: 100 }, (_, i) => ({
  id: `q${i}`,
  category: cats[i % cats.length],
  shuffleKey: String((i * 7919) % 1000).padStart(4, "0"),
  lastUsedDay: null,
}));

describe("selectDailyQuestions", () => {
  it("is deterministic and picks 7 distinct categories", () => {
    const a = selectDailyQuestions(pool, "2026-11-29");
    const b = selectDailyQuestions([...pool].reverse(), "2026-11-29");
    expect(a).toEqual(b);
    expect(a).toHaveLength(7);
    const chosenCats = a.map((id) => pool.find((q) => q.id === id)!.category);
    expect(new Set(chosenCats).size).toBe(7);
  });
  it("skips questions used within the cooldown", () => {
    const first = selectDailyQuestions(pool, "2026-11-29");
    const used = pool.map((q) => (first.includes(q.id) ? { ...q, lastUsedDay: "2026-11-29" } : q));
    const next = selectDailyQuestions(used, "2026-11-30");
    expect(next.some((id) => first.includes(id))).toBe(false);
  });
  it("allows reuse after 365 days", () => {
    const first = selectDailyQuestions(pool, "2025-01-01");
    const used = pool.map((q) => (first.includes(q.id) ? { ...q, lastUsedDay: "2025-01-01" } : q));
    expect(selectDailyQuestions(used, "2026-01-01")).toEqual(first);
  });
  it("falls back to least-recently-used when the pool is exhausted", () => {
    const all = pool.map((q, i) => ({ ...q, lastUsedDay: i < 50 ? "2026-01-01" : "2026-06-01" }));
    const out = selectDailyQuestions(all, "2026-11-29");
    expect(out).toHaveLength(7);
    for (const id of out) expect(Number(id.slice(1))).toBeLessThan(50);
  });
});

describe("school grades", () => {
  const school: Candidate[] = Array.from({ length: 320 }, (_, i) => ({
    id: `s${i}`,
    category: cats[i % 8],
    shuffleKey: String((i * 7919) % 1000).padStart(4, "0"),
    lastUsedDay: null,
    grade: 1 + (Math.floor(i / 8) % 10),
  }));
  it("ramps from grade 1–2 up to grade 9–10, easiest first, distinct subjects", () => {
    const out = selectDailyQuestions(school, "2026-12-05");
    const grades = out.map((id) => school.find((q) => q.id === id)!.grade!);
    expect(grades).toEqual([...grades].sort((a, b) => a - b));
    expect(grades[0]).toBeLessThanOrEqual(2);
    expect(grades.at(-1)).toBeGreaterThanOrEqual(9);
    expect(new Set(out.map((id) => school.find((q) => q.id === id)!.category)).size).toBe(7);
  });
  it("bands cover 1 to 10", () => {
    const b = gradeBandsFor(7);
    expect(b[0][0]).toBe(1);
    expect(b.at(-1)![1]).toBe(10);
  });
});

describe("slotOrderFor", () => {
  it("is a deterministic permutation of the 7 slots", () => {
    const a = slotOrderFor("2026-11-29", "s");
    expect(a).toEqual(slotOrderFor("2026-11-29", "s"));
    expect([...a].sort()).toEqual([...SLOTS].sort());
  });
  it("varies day to day", () => {
    const orders = new Set(Array.from({ length: 20 }, (_, i) => slotOrderFor(`2026-12-${String(i + 1).padStart(2, "0")}`, "s").join()));
    expect(orders.size).toBeGreaterThan(5);
  });
});
