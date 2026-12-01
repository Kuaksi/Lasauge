/** Town buildings. (x, y, w, h) = the building's pixel rect; the door is centred on its layout door tiles. PLACEHOLDER art. */
import type { PixBuf } from "../../../src/lib/sprites/pixbuf";
import { BUILDING_BY_ID, TILE, type BuildingId } from "../../../src/lib/town/layout";
import { BUILDINGS_A } from "./buildings-a";
import { BUILDINGS_B } from "./buildings-b";

export type BuildingArt = (b: PixBuf, x: number, y: number, w: number, h: number) => void;

const flat = (id: BuildingId, wall: string, roof: string): BuildingArt => (b, x, y, w, h) => {
  b.rect(x, y, w, h, wall);
  b.rect(x, y, w, Math.floor(h * 0.45), roof);
  const d = BUILDING_BY_ID[id].door;
  if (d) b.rect(d.x * TILE + 4, y + h - 14, d.w * TILE - 8, 14, "#3a2614");
};

export const BUILDING_ART: Record<BuildingId, BuildingArt> = {
  gate: flat("gate", "#8a8a96", "#5a5a66"),
  arena: flat("arena", "#d8b888", "#b0905a"),
  raid: flat("raid", "#4a3a5a", "#7a3aa8"),
  cathedral: flat("cathedral", "#f6f0e2", "#d6ccb8"),
  quest: flat("quest", "#8a5a34", "#6e3e2c"),
  fame: flat("fame", "#d8c890", "#f2c94c"),
  academy: flat("academy", "#8a9ad8", "#3a4a9b"),
  phburgers: flat("phburgers", "#4ac0b0", "#c0402a"),
  shop: flat("shop", "#e8d8b8", "#d04a4a"),
  inn: flat("inn", "#e8c898", "#8a4a2a"),
  cobblestone: flat("cobblestone", "#9a9488", "#6a645a"),
  houseA: flat("houseA", "#f0a878", "#b04a3a"),
  houseB: flat("houseB", "#88c0e8", "#b04a3a"),
  houseC: flat("houseC", "#f0d878", "#b04a3a"),
  houseD: flat("houseD", "#c8a8e8", "#b04a3a"),
  ...BUILDINGS_A,
  ...BUILDINGS_B,
};
