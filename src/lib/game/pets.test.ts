import { describe, expect, it } from "vitest";
import { ZONES } from "@/lib/combat/stages";
import { PETS, petPower } from "./pets";

describe("pets", () => {
  it("every campaign monster and boss can become a pet", () => {
    expect(PETS).toHaveLength(ZONES.reduce((n, z) => n + z.monsters.length + 1, 0));
    expect(new Set(PETS.map((p) => p.id)).size).toBe(PETS.length);
  });
  it("later zones and bosses make stronger pets", () => {
    expect(petPower({ zone: 2, boss: false }).strike).toBeGreaterThan(petPower({ zone: 1, boss: false }).strike);
    expect(petPower({ zone: 1, boss: true }).strike).toBeGreaterThan(petPower({ zone: 1, boss: false }).strike);
  });
});
