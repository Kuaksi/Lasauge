import { describe, expect, it } from "vitest";
import { ZONES } from "@/lib/combat/stages";
import { EVENT_BOSSES, RAID_BOSSES } from "@/lib/raid/config";
import { PETS, petPower } from "./pets";

describe("pets", () => {
  it("every campaign monster and boss can become a pet", () => {
    expect(PETS).toHaveLength(ZONES.reduce((n, z) => n + z.monsters.length + 1, 0) + RAID_BOSSES.length + EVENT_BOSSES.length);
    expect(new Set(PETS.map((p) => p.id)).size).toBe(PETS.length);
  });
  it("later zones and bosses make stronger pets", () => {
    expect(petPower({ zone: 2, boss: false }).strike).toBeGreaterThan(petPower({ zone: 1, boss: false }).strike);
    expect(petPower({ zone: 1, boss: true }).strike).toBeGreaterThan(petPower({ zone: 1, boss: false }).strike);
  });
});

describe("raid special drop", () => {
  it("everyone who helped has a chance; it grows with damage; the top dealer has the best odds", async () => {
    const { specialDropChance } = await import("@/lib/raid/config");
    expect(specialDropChance(0, 1000)).toBeCloseTo(0.05);
    expect(specialDropChance(500, 1000)).toBeCloseTo(0.225);
    expect(specialDropChance(1000, 1000)).toBeCloseTo(0.4);
  });
  it("raid bosses can be pets, the strongest of all", () => {
    const raidPet = PETS.find((p) => p.id.startsWith("raid-"))!;
    expect(raidPet).toBeTruthy();
    expect(Math.max(...PETS.filter((p) => !p.id.startsWith("raid-") && !p.bossStrike).map((p) => petPower(p).strike))).toBeLessThan(petPower(raidPet).strike);
  });
  it("Venom (Carnage event reward) out-hits every other pet and hits bosses harder still", () => {
    const venom = PETS.find((p) => p.id === "pet-venom")!;
    expect(venom.bossStrike).toBeGreaterThan(1);
    expect(Math.max(...PETS.filter((p) => p !== venom).map((p) => petPower(p, "mythic").strike))).toBeLessThan(petPower(venom, "mythic").strike);
  });
});

import { PET_GRADES, parsePartyEntry, partyEntry, rollPetGrade } from "./pets";
import { partyPets } from "@/lib/combat/profile";

describe("pet grades", () => {
  it("rolls Common 50%, Uncommon 28.5%, Rare 13%, Epic 5%, Legendary 2.5%, Mythic 1%", () => {
    let s = 3;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const n = 50_000;
    const count: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const g = rollPetGrade(rand);
      count[g] = (count[g] ?? 0) + 1;
    }
    for (const g of PET_GRADES) expect(count[g.id] / n).toBeCloseTo(g.chance, 1);
    expect(PET_GRADES.reduce((a, g) => a + g.chance, 0)).toBeCloseTo(1);
    expect(count.mythic / n).toBeGreaterThan(0.005);
    expect(count.mythic / n).toBeLessThan(0.02);
  });
  it("a better grade means a stronger pet", () => {
    const p = { zone: 3, boss: false };
    const strikes = PET_GRADES.map((g) => petPower(p, g.id).strike);
    for (let i = 1; i < strikes.length; i++) expect(strikes[i]).toBeGreaterThan(strikes[i - 1]);
  });
  it("party entries keep their grade (old plain ids still work)", () => {
    expect(parsePartyEntry("wolf")).toEqual({ id: "wolf", grade: "common" });
    expect(parsePartyEntry(partyEntry("wolf", "epic"))).toEqual({ id: "wolf", grade: "epic" });
    expect(parsePartyEntry("wolf@bogus").grade).toBe("common");
    // pets caught with the older grade names keep their strength on the new scale
    expect(parsePartyEntry("wolf@alpha").grade).toBe("epic");
    expect(parsePartyEntry("wolf@prismatic").grade).toBe("legendary");
    const party = partyPets("warrior", ["slime", "wolf@rare", "wolf", "nope"]);
    expect(party.map((p) => [p.id, p.grade])).toEqual([["slime", "common"], ["wolf", "rare"]]);
  });
});
