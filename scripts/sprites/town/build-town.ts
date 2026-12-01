/** Composes the town map: ground → water → decor → buildings, into public/sprites/town/map.png (1024×768). */
import { PixBuf } from "../../../src/lib/sprites/pixbuf";
import { BUILDINGS, DECOR, MAP_H, MAP_W, TILE } from "../../../src/lib/town/layout";
import { BUILDING_ART } from "./buildings";
import { DECOR_ART } from "./decor";
import { paintGround } from "./terrain";

export function buildTownSprites(): Record<string, PixBuf> {
  const b = new PixBuf(MAP_W * TILE, MAP_H * TILE);
  paintGround(b);
  // decor sorted top→bottom so lower things overlap higher ones
  for (const d of [...DECOR].sort((a, c) => a.y - c.y)) DECOR_ART[d.kind](b, d.x * TILE, d.y * TILE);
  for (const bl of [...BUILDINGS].sort((a, c) => a.y + a.h - (c.y + c.h))) BUILDING_ART[bl.id](b, bl.x * TILE, bl.y * TILE, bl.w * TILE, bl.h * TILE);
  return { "town/map.png": b };
}
