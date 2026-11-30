import { describe, expect, it } from "vitest";
import { ZONES } from "@/lib/combat/stages";
import { RAID_BOSSES } from "@/lib/raid/config";
import { PETS, petPower } from "./pets";

describe("pets", () => {
  it("every campaign monster and boss can become a pet", () => {
    expect(PETS).toHaveLength(ZONES.reduce((n, z) => n + z.monsters.length + 1, 0) + RAID_BOSSES.length);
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
    expect(Math.max(...PETS.filter((p) => !p.id.startsWith("raid-")).map((p) => petPower(p).strike))).toBeLessThan(petPower(raidPet).strike);
  });
});
