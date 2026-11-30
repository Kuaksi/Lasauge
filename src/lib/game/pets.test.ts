import { describe, expect, it } from "vitest";
import { ANSWER_TIERS as TIERS } from "./config";
import { EGG_CHANCE, PETS, PET_DROP, hatch, rollPet } from "./pets";

let s = 99;
const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);

describe("pets", () => {
  it("has 12 pets with 2 per rarity and valid drop tables", () => {
    expect(PETS).toHaveLength(12);
    for (const t of TIERS) {
      expect(PETS.filter((p) => p.rarity === t)).toHaveLength(2);
      expect(Object.values(PET_DROP[t]).reduce((a, b) => a + b, 0)).toBe(100);
    }
  });
  it("common answers never find eggs; rarer answers find more", () => {
    expect(EGG_CHANCE.common).toBe(0);
    for (let i = 1; i < TIERS.length; i++) expect(EGG_CHANCE[TIERS[i]]).toBeGreaterThan(EGG_CHANCE[TIERS[i - 1]]);
    for (let i = 0; i < 2000; i++) expect(rollPet("common", rand)).toBeNull();
  });
  it("keeps Mythic pets super rare", () => {
    let mythic = 0;
    for (let i = 0; i < 20000; i++) if (hatch("mythic", rand).rarity === "mythic") mythic++;
    expect(mythic / 20000).toBeLessThan(0.08);
    for (let i = 0; i < 3000; i++) expect(hatch("epic", rand).rarity).not.toBe("mythic");
  });
});
