import { describe, expect, it } from "vitest";
import { addDays, dayKeyFor, daysBetween, msUntilReset, nextResetAt, startOfDay } from "./day";

describe("dayKeyFor (America/New_York)", () => {
  it("rolls over at midnight Eastern in winter (EST, UTC-5)", () => {
    expect(dayKeyFor(new Date("2026-01-15T04:59:59Z"))).toBe("2026-01-14");
    expect(dayKeyFor(new Date("2026-01-15T05:00:00Z"))).toBe("2026-01-15");
  });
  it("rolls over at midnight Eastern in summer (EDT, UTC-4)", () => {
    expect(dayKeyFor(new Date("2026-07-04T03:59:59Z"))).toBe("2026-07-03");
    expect(dayKeyFor(new Date("2026-07-04T04:00:00Z"))).toBe("2026-07-04");
  });
  it("handles the spring-forward DST day", () => {
    // 2026-03-08: clocks jump 02:00 → 03:00 EST→EDT.
    expect(dayKeyFor(new Date("2026-03-08T04:59:00Z"))).toBe("2026-03-07");
    expect(dayKeyFor(new Date("2026-03-08T05:00:00Z"))).toBe("2026-03-08");
    expect(dayKeyFor(new Date("2026-03-09T03:59:00Z"))).toBe("2026-03-08");
    expect(dayKeyFor(new Date("2026-03-09T04:00:00Z"))).toBe("2026-03-09");
  });
  it("handles the fall-back DST day", () => {
    // 2026-11-01: clocks fall 02:00 → 01:00 EDT→EST.
    expect(dayKeyFor(new Date("2026-11-01T03:59:00Z"))).toBe("2026-10-31");
    expect(dayKeyFor(new Date("2026-11-01T04:00:00Z"))).toBe("2026-11-01");
    expect(dayKeyFor(new Date("2026-11-02T04:59:00Z"))).toBe("2026-11-01");
    expect(dayKeyFor(new Date("2026-11-02T05:00:00Z"))).toBe("2026-11-02");
  });
});

describe("startOfDay / nextResetAt", () => {
  it("returns the UTC instant of Eastern midnight", () => {
    expect(startOfDay("2026-01-15").toISOString()).toBe("2026-01-15T05:00:00.000Z");
    expect(startOfDay("2026-07-04").toISOString()).toBe("2026-07-04T04:00:00.000Z");
    expect(startOfDay("2026-03-08").toISOString()).toBe("2026-03-08T05:00:00.000Z");
    expect(startOfDay("2026-03-09").toISOString()).toBe("2026-03-09T04:00:00.000Z");
    expect(startOfDay("2026-11-01").toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(startOfDay("2026-11-02").toISOString()).toBe("2026-11-02T05:00:00.000Z");
  });
  it("finds the next reset across DST", () => {
    expect(nextResetAt(new Date("2026-03-08T12:00:00Z")).toISOString()).toBe("2026-03-09T04:00:00.000Z");
    expect(nextResetAt(new Date("2026-11-01T12:00:00Z")).toISOString()).toBe("2026-11-02T05:00:00.000Z");
    expect(msUntilReset(new Date("2026-01-15T04:59:59Z"))).toBe(1000);
  });
});

describe("day arithmetic", () => {
  it("adds days across month/year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-01-01", "2026-12-31")).toBe(364);
  });
});
