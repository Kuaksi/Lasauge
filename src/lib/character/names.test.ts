import { describe, expect, it } from "vitest";
import { cleanName, nameKey, suggestName, validateName } from "./names";

describe("validateName", () => {
  it("accepts normal names", () => {
    for (const n of ["Pixelbane", "CritLord Vex", "B-Rabbit_9", "Zed"]) expect(validateName(n)).toBeNull();
  });
  it("enforces length and characters", () => {
    expect(validateName("ab")).toMatch(/at least/i);
    expect(validateName("a".repeat(17))).toMatch(/at most/i);
    expect(validateName("Bad!Name")).toMatch(/letters/i);
    expect(validateName("123")).toMatch(/letter/i);
  });
  it("filters profanity, including leetspeak and separators", () => {
    expect(validateName("Sh1tLord")).not.toBeNull();
    expect(validateName("f u c k")).not.toBeNull();
  });
  it("avoids the Scunthorpe problem", () => {
    expect(validateName("Scunthorpe")).toBeNull();
    expect(validateName("Cockatrice")).toBeNull();
    expect(validateName("Assassin")).toBeNull();
  });
  it("normalizes whitespace and case for uniqueness", () => {
    expect(cleanName("  Crit   Lord ")).toBe("Crit Lord");
    expect(nameKey("CritLord")).toBe(nameKey("critlord"));
  });
  it("suggests valid names", () => {
    for (let i = 0; i < 200; i++) expect(validateName(suggestName())).toBeNull();
  });
});
