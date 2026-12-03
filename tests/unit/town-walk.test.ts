import { describe, expect, it } from "vitest";
import { BUILDING_BY_ID, SPAWN, doorAt, solidAt } from "@/lib/town/layout";
import { canStand, findPath, moveWithCollision, nearestWalkable, slideMove } from "@/lib/town/walk";

describe("town walking", () => {
  it("the spawn point is free and you can't walk into a building", () => {
    expect(canStand(SPAWN)).toBe(true);
    const fountainTop = { x: 31.5, y: 22.9 }; // just above the fountain
    expect(canStand(fountainTop)).toBe(true);
    const moved = moveWithCollision(fountainTop, 0, 1);
    expect(moved.y).toBe(fountainTop.y); // blocked by the fountain
  });

  it("slides along walls (blocked axis only)", () => {
    const p = { x: 31.5, y: 22.9 };
    const m = moveWithCollision(p, 0.5, 0.5);
    expect(m.x).toBe(32);
    expect(m.y).toBe(22.9);
  });

  it("the joystick slides along walls at full speed, but pushing straight into a wall stops", () => {
    const p = { x: 31.5, y: 22.9 }; // fountain right below
    const step = 0.2;
    const d = step / Math.SQRT2;
    const m = slideMove(p, d, d); // diagonal down-right into the fountain
    expect(m.y).toBe(22.9);
    expect(m.x - p.x).toBeCloseTo(step, 5); // the whole step, not just the x part
    expect(slideMove(p, 0.01, 0.2).x - p.x).toBeCloseTo(0.01, 5); // (almost) straight into it: no sideways dash
  });

  it("finds a path from the plaza to every door, never through a solid tile", () => {
    for (const id of ["arena", "raid", "gate", "academy", "shop", "inn", "quest", "fame", "cathedral", "phburgers", "cobblestone"] as const) {
      const b = BUILDING_BY_ID[id];
      const door = { x: b.door!.x + 0.5, y: b.y + b.h + 0.75 };
      const path = findPath(SPAWN, door);
      expect(path, id).not.toBeNull();
      for (const p of path!) expect(solidAt(Math.floor(p.x), Math.floor(p.y))).toBe(false);
      const end = path!.at(-1)!;
      expect(doorAt(Math.floor(end.x), Math.floor(end.y))?.id, id).toBe(id);
    }
  });

  it("tapping a solid spot walks to the nearest free tile", () => {
    const fountainMiddle = nearestWalkable(31, 25);
    expect(fountainMiddle).not.toBeNull();
    expect(solidAt(fountainMiddle!.x, fountainMiddle!.y)).toBe(false);
  });
});
