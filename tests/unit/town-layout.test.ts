import { describe, expect, it } from "vitest";
import { BUILDINGS, DECOR, DECOR_SIZE, MAP_H, MAP_W, ROADS, SPAWN, WATER, doorAt, groundAt, solidAt, type Rect } from "@/lib/town/layout";

const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const decorRects = DECOR.map((d) => ({ ...d, ...DECOR_SIZE[d.kind] }));

describe("town layout", () => {
  it("buildings, decor and water don't overlap", () => {
    const solids: (Rect & { name: string })[] = [
      ...BUILDINGS.map((b) => ({ ...b, name: b.id })),
      ...WATER.map((w, i) => ({ ...w, name: `water${i}` })),
      ...decorRects.map((d, i) => ({ ...d, name: `${d.kind}@${d.x},${d.y}#${i}` })),
    ];
    const clashes: string[] = [];
    for (let i = 0; i < solids.length; i++) for (let j = i + 1; j < solids.length; j++) if (overlap(solids[i], solids[j])) clashes.push(`${solids[i].name} × ${solids[j].name}`);
    expect(clashes).toEqual([]);
  });

  it("everything is inside the map", () => {
    for (const r of [...BUILDINGS, ...WATER, ...ROADS, ...decorRects]) {
      expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= MAP_W && r.y + r.h <= MAP_H, JSON.stringify(r)).toBe(true);
    }
  });

  it("no solid decor sits on a road, and every door tile is walkable road", () => {
    for (const d of decorRects.filter((d) => d.solid)) {
      for (let y = d.y; y < d.y + d.h; y++) for (let x = d.x; x < d.x + d.w; x++) expect(groundAt(x, y), `${d.kind}@${d.x},${d.y}`).not.toBe("road");
    }
    for (const b of BUILDINGS.filter((b) => b.door)) {
      for (let x = b.door!.x; x < b.door!.x + b.door!.w; x++) {
        expect(solidAt(x, b.y + b.h), `${b.id} door`).toBe(false);
        expect(doorAt(x, b.y + b.h)?.id).toBe(b.id);
        expect(x >= b.x && x < b.x + b.w, `${b.id} door inside its front`).toBe(true);
      }
    }
  });

  it("every door can be reached on foot from the spawn point", () => {
    const seen = new Uint8Array(MAP_W * MAP_H);
    const q: [number, number][] = [[Math.floor(SPAWN.x), Math.floor(SPAWN.y)]];
    expect(solidAt(q[0][0], q[0][1])).toBe(false);
    seen[q[0][1] * MAP_W + q[0][0]] = 1;
    while (q.length) {
      const [x, y] = q.shift()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (solidAt(nx, ny) || seen[ny * MAP_W + nx]) continue;
        seen[ny * MAP_W + nx] = 1;
        q.push([nx, ny]);
      }
    }
    for (const b of BUILDINGS.filter((b) => b.door)) expect(seen[(b.y + b.h) * MAP_W + b.door!.x], b.id).toBe(1);
  });
});
