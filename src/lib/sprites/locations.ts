/**
 * Places you can enter from the town square (scene pixels match the hand-drawn scenes in
 * scripts/sprites/pixelart/scenes/*.ts). `secrets` are the hidden LASAUGE! items.
 */
import type { SecretId } from "@/lib/game/secrets";

export interface Rect { x: number; y: number; w: number; h: number }
export interface LocationDef {
  id: "ph-burgers" | "cathedral" | "cobblestone";
  name: string;
  blurb: string;
  scene: string;
  w: number;
  h: number;
  heroFeet: { x: number; y: number };
  secrets: { id: SecretId; rect: Rect }[];
  /** false until the scene art exists (door hidden, page 404) */
  ready: boolean;
}

export const LOCATIONS: Record<LocationDef["id"], LocationDef> = {
  "ph-burgers": {
    id: "ph-burgers",
    name: "PH Burgers",
    blurb: "Best burgers in León. Smells like grilled onions and secret sauce.",
    scene: "ph-burgers",
    w: 200,
    h: 85,
    heroFeet: { x: 100, y: 80 },
    secrets: [{ id: "sauce", rect: { x: 115, y: 35, w: 11, h: 13 } }],
    ready: true,
  },
  cathedral: {
    id: "cathedral",
    name: "León Cathedral",
    blurb: "Cool, quiet and golden. Your footsteps echo.",
    scene: "cathedral",
    w: 200,
    h: 85,
    heroFeet: { x: 100, y: 80 },
    secrets: [
      { id: "ring", rect: { x: 102, y: 31, w: 11, h: 11 } },
      { id: "flag", rect: { x: 57, y: 16, w: 16, h: 17 } },
    ],
    ready: true,
  },
  cobblestone: {
    id: "cobblestone",
    name: "Cobblestone",
    blurb: "Old stone walls, a bombsite painted B, and too many crates.",
    scene: "cobblestone",
    w: 200,
    h: 85,
    heroFeet: { x: 100, y: 80 },
    secrets: [{ id: "golf", rect: { x: 134, y: 44, w: 13, h: 20 } }],
    ready: true,
  },
};

/** Doors in the town square (leon.png, 400×96) that lead to each place. */
export const TOWN_DOORS: { id: LocationDef["id"]; label: string; rect: Rect }[] = [
  { id: "cobblestone", label: "Cobblestone", rect: { x: 40, y: 36, w: 30, h: 38 } },
  { id: "cathedral", label: "Cathedral", rect: { x: 176, y: 48, w: 24, h: 26 } },
  { id: "ph-burgers", label: "PH Burgers", rect: { x: 224, y: 57, w: 11, h: 17 } },
];

export const OPEN_DOORS = TOWN_DOORS.filter((d) => LOCATIONS[d.id].ready);
