/**
 * The town (hub) map: a top-down city you can run around in. Shared by the game (walking, collisions, doors)
 * and the art build (scripts/sprites/town → public/sprites/town/map.png).
 *
 * Units: TILES of 16×16 px. The map is 64×48 tiles (1024×768 px). Building rects are fully solid; each building's
 * door is the row of walkable tiles right below its rect. Walk onto the door (or press Enter next to it) to go in.
 * Secret buildings (cathedral, PH Burgers, Cobblestone) have no label or button — walking into the door enters.
 */
export const TILE = 16;
export const MAP_W = 64;
export const MAP_H = 48;

export interface Rect { x: number; y: number; w: number; h: number }

export type BuildingId =
  | "gate" | "arena" | "raid" | "cathedral" | "quest" | "fame" | "academy" | "phburgers" | "shop" | "inn" | "cobblestone"
  | "houseA" | "houseB" | "houseC" | "houseD";

export interface Building extends Rect {
  id: BuildingId;
  /** where the door leads; null = decoration only */
  href: string | null;
  label?: string;
  icon?: string;
  /** first door tile x and how many tiles wide; the door row is y + h */
  door?: { x: number; w: number };
  /** hidden: no label and no Enter button, walking into the door enters */
  secret?: boolean;
}

export const BUILDINGS: Building[] = [
  { id: "gate", x: 28, y: 0, w: 8, h: 4, href: "/raid", label: "Raid Gate", icon: "⚔", door: { x: 31, w: 2 } },
  { id: "arena", x: 3, y: 3, w: 14, h: 11, href: "/arena", label: "Arena", icon: "🤺", door: { x: 9, w: 2 } },
  { id: "raid", x: 47, y: 3, w: 14, h: 11, href: "/raid", label: "Raid Portal", icon: "🐉", door: { x: 53, w: 2 } },
  { id: "cathedral", x: 24, y: 6, w: 16, h: 12, href: "/town/cathedral", door: { x: 31, w: 2 }, secret: true },
  { id: "quest", x: 37, y: 21, w: 3, h: 2, href: "/quest", label: "Quest Board", icon: "📜", door: { x: 37, w: 3 } },
  { id: "fame", x: 24, y: 21, w: 3, h: 3, href: "/ranks", label: "Hall of Fame", icon: "🏆", door: { x: 24, w: 3 } },
  { id: "academy", x: 3, y: 18, w: 12, h: 9, href: "/hero/edit", label: "Hero Academy", icon: "🧙", door: { x: 8, w: 2 } },
  { id: "phburgers", x: 49, y: 18, w: 11, h: 9, href: "/town/ph-burgers", door: { x: 54, w: 2 }, secret: true },
  { id: "shop", x: 50, y: 32, w: 10, h: 6, href: "/hero", label: "Wardrobe", icon: "👗", door: { x: 54, w: 2 } },
  { id: "inn", x: 4, y: 33, w: 11, h: 8, href: "/hero", label: "Your Home", icon: "🏠", door: { x: 9, w: 2 } },
  { id: "cobblestone", x: 37, y: 36, w: 10, h: 8, href: "/town/cobblestone", door: { x: 41, w: 2 }, secret: true },
  { id: "houseA", x: 17, y: 33, w: 6, h: 4, href: null },
  { id: "houseB", x: 50, y: 40, w: 6, h: 5, href: null },
  { id: "houseC", x: 57, y: 40, w: 5, h: 5, href: null },
  { id: "houseD", x: 17, y: 1, w: 5, h: 3, href: null },
];
export const BUILDING_BY_ID = Object.fromEntries(BUILDINGS.map((b) => [b.id, b])) as Record<BuildingId, Building>;

/** Cobblestone plaza in the middle of town (walkable) */
export const PLAZA: Rect = { x: 17, y: 18, w: 30, h: 14 };
/** Cobbled roads (walkable). Everything else outside buildings/decor/water is grass (walkable). */
export const ROADS: Rect[] = [
  { x: 21, y: 4, w: 25, h: 2 }, // north lane in front of the Boss Gate
  { x: 21, y: 6, w: 2, h: 12 }, // lanes down both sides of the cathedral to the plaza
  { x: 41, y: 6, w: 2, h: 12 },
  { x: 30, y: 32, w: 4, h: 15 }, // south street
  { x: 4, y: 29, w: 56, h: 3 }, // east–west main street (statues guard both ends)
  { x: 9, y: 14, w: 2, h: 15 }, // arena
  { x: 53, y: 14, w: 2, h: 4 }, // raid → PH Burgers side
  { x: 46, y: 14, w: 9, h: 2 },
  { x: 46, y: 14, w: 2, h: 15 },
  { x: 8, y: 27, w: 2, h: 2 }, // academy
  { x: 54, y: 27, w: 2, h: 2 }, // PH Burgers
  { x: 47, y: 32, w: 2, h: 7 }, // market
  { x: 47, y: 38, w: 9, h: 2 },
  { x: 9, y: 32, w: 2, h: 1 }, // home
  { x: 9, y: 41, w: 2, h: 2 },
  { x: 34, y: 44, w: 9, h: 2 }, // cobblestone
  { x: 41, y: 44, w: 2, h: 1 },
];
/** Pond (solid) */
export const WATER: Rect[] = [{ x: 18, y: 38, w: 11, h: 7 }];

export type DecorKind = "tree" | "pine" | "bush" | "fountain" | "lamp" | "bench" | "flowers" | "well" | "palm" | "statue" | "crates";
export interface Decor { kind: DecorKind; x: number; y: number }
/** Footprint (tiles) and whether it blocks walking. Drawn with its top-left at (x, y). */
export const DECOR_SIZE: Record<DecorKind, { w: number; h: number; solid: boolean }> = {
  tree: { w: 2, h: 2, solid: true },
  pine: { w: 2, h: 3, solid: true },
  palm: { w: 2, h: 3, solid: true },
  bush: { w: 1, h: 1, solid: true },
  fountain: { w: 6, h: 4, solid: true },
  lamp: { w: 1, h: 2, solid: true },
  bench: { w: 2, h: 1, solid: false },
  flowers: { w: 1, h: 1, solid: false },
  well: { w: 2, h: 2, solid: true },
  statue: { w: 2, h: 2, solid: true },
  crates: { w: 2, h: 2, solid: true },
};

export const DECOR: Decor[] = [
  { kind: "fountain", x: 29, y: 23 },
  // plaza lamps and benches
  { kind: "lamp", x: 20, y: 20 }, { kind: "lamp", x: 43, y: 20 }, { kind: "lamp", x: 20, y: 26 }, { kind: "lamp", x: 43, y: 26 },
  { kind: "bench", x: 22, y: 27 }, { kind: "bench", x: 40, y: 27 }, { kind: "bench", x: 28, y: 20 }, { kind: "bench", x: 34, y: 20 },
  { kind: "palm", x: 18, y: 22 }, { kind: "palm", x: 44, y: 22 },
  { kind: "flowers", x: 27, y: 28 }, { kind: "flowers", x: 36, y: 28 }, { kind: "flowers", x: 23, y: 25 }, { kind: "flowers", x: 40, y: 25 },
  // north: trees along the wall, around the arena and the raid portal
  { kind: "pine", x: 1, y: 15 }, { kind: "pine", x: 4, y: 15 }, { kind: "tree", x: 13, y: 15 }, { kind: "tree", x: 15, y: 16 },
  { kind: "pine", x: 18, y: 8 }, { kind: "tree", x: 18, y: 13 }, { kind: "tree", x: 44, y: 11 }, { kind: "pine", x: 44, y: 6 },
  { kind: "pine", x: 59, y: 15 }, { kind: "tree", x: 56, y: 15 }, { kind: "bush", x: 18, y: 7 }, { kind: "bush", x: 45, y: 9 },
  { kind: "crates", x: 36, y: 2 }, { kind: "well", x: 39, y: 2 }, { kind: "flowers", x: 25, y: 3 }, { kind: "flowers", x: 42, y: 3 },
  // west / east
  { kind: "tree", x: 1, y: 23 }, { kind: "bush", x: 15, y: 21 }, { kind: "bush", x: 15, y: 24 }, { kind: "flowers", x: 12, y: 28 },
  { kind: "tree", x: 61, y: 20 }, { kind: "palm", x: 61, y: 33 }, { kind: "bush", x: 48, y: 27 }, { kind: "flowers", x: 57, y: 28 },
  { kind: "statue", x: 2, y: 30 }, { kind: "statue", x: 60, y: 30 },
  // south: home garden, pond, Cobblestone corner
  { kind: "tree", x: 1, y: 36 }, { kind: "tree", x: 1, y: 42 }, { kind: "pine", x: 6, y: 43 }, { kind: "tree", x: 13, y: 43 },
  { kind: "flowers", x: 5, y: 41 }, { kind: "flowers", x: 13, y: 41 }, { kind: "bench", x: 23, y: 37 },
  { kind: "tree", x: 16, y: 44 }, { kind: "palm", x: 27, y: 33 }, { kind: "bush", x: 28, y: 45 }, { kind: "tree", x: 24, y: 32 },
  { kind: "crates", x: 35, y: 41 }, { kind: "tree", x: 47, y: 44 }, { kind: "bush", x: 60, y: 45 }, { kind: "bush", x: 44, y: 45 },
  { kind: "flowers", x: 33, y: 34 }, { kind: "flowers", x: 46, y: 34 },
];

/** Where the hero appears in town (tile coords, feet) */
export const SPAWN = { x: 32, y: 30.5 };
/** The cat wanders back and forth along this plaza line (tile coords) */
export const CAT_PATH = { y: 28.6, x0: 19, x1: 28 };
/** PH Burgers sign burger (a secret), in pixels relative to the PH Burgers building's top-left */
export const BURGER_SIGN: Rect = { x: 120, y: 10, w: 22, h: 18 };

const inside = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** Solid tiles: map edge walls, buildings, water and solid decor. Door rows stay walkable. */
export const SOLID: Uint8Array = (() => {
  const s = new Uint8Array(MAP_W * MAP_H);
  const mark = (x: number, y: number) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H && (s[y * MAP_W + x] = 1);
  for (let x = 0; x < MAP_W; x++) { mark(x, 0); mark(x, MAP_H - 1); }
  for (let y = 0; y < MAP_H; y++) { mark(0, y); mark(MAP_W - 1, y); }
  for (const b of BUILDINGS) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) mark(x, y);
  for (const w of WATER) for (let y = w.y; y < w.y + w.h; y++) for (let x = w.x; x < w.x + w.w; x++) mark(x, y);
  for (const d of DECOR) {
    const z = DECOR_SIZE[d.kind];
    if (!z.solid) continue;
    for (let y = d.y; y < d.y + z.h; y++) for (let x = d.x; x < d.x + z.w; x++) mark(x, y);
  }
  return s;
})();

export function solidAt(tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return true;
  return SOLID[ty * MAP_W + tx] === 1;
}

export type Ground = "grass" | "road" | "plaza" | "water";
export function groundAt(tx: number, ty: number): Ground {
  if (WATER.some((w) => inside(w, tx, ty))) return "water";
  if (ROADS.some((r) => inside(r, tx, ty))) return "road";
  if (inside(PLAZA, tx, ty)) return "plaza";
  return "grass";
}

/** The building whose door row contains this tile (or the row below it). */
export function doorAt(tx: number, ty: number): Building | null {
  for (const b of BUILDINGS) {
    if (!b.door || !b.href) continue;
    const dy = b.y + b.h;
    if ((ty === dy || ty === dy + 1) && tx >= b.door.x && tx < b.door.x + b.door.w) return b;
  }
  return null;
}
