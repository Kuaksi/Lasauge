/**
 * Town movement: free 8-direction walking with tile collisions, and tap-to-walk pathfinding.
 * Positions are in TILE units (fractional); (x, y) is the hero's feet.
 */
import { MAP_H, MAP_W, solidAt } from "./layout";

export interface Pt { x: number; y: number }

/** the hero's feet box, in tiles (half width, height above the feet) */
const FOOT = { hw: 0.3, h: 0.35 };

function boxFree(x: number, y: number) {
  const x0 = Math.floor(x - FOOT.hw), x1 = Math.floor(x + FOOT.hw - 1e-6);
  const y0 = Math.floor(y - FOOT.h), y1 = Math.floor(y - 1e-6);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (solidAt(tx, ty)) return false;
  return true;
}

/** Move by (dx, dy) tiles, sliding along walls: each axis is tried on its own. */
export function moveWithCollision(p: Pt, dx: number, dy: number): Pt {
  let { x, y } = p;
  if (dx && boxFree(x + dx, y)) x += dx;
  if (dy && boxFree(x, y + dy)) y += dy;
  return { x, y };
}

export const canStand = (p: Pt) => boxFree(p.x, p.y);

/** Nearest walkable tile to (tx, ty) (itself when walkable), searching outward. */
export function nearestWalkable(tx: number, ty: number): Pt | null {
  for (let r = 0; r < 12; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = tx + dx, y = ty + dy;
        if (x > 0 && y > 0 && x < MAP_W - 1 && y < MAP_H - 1 && !solidAt(x, y)) return { x, y };
      }
  return null;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/**
 * Shortest tile path (8 directions, no cutting corners past solid tiles) from the hero's tile to a goal tile.
 * Returns tile centres to walk through (excluding the start), or null when unreachable.
 */
export function findPath(from: Pt, goal: Pt): Pt[] | null {
  const sx = Math.floor(from.x), sy = Math.floor(from.y - 0.01);
  const gx = Math.floor(goal.x), gy = Math.floor(goal.y);
  if (solidAt(gx, gy)) return null;
  const prev = new Int32Array(MAP_W * MAP_H).fill(-1);
  const start = sy * MAP_W + sx;
  prev[start] = start;
  const q = [start];
  for (let i = 0; i < q.length; i++) {
    const cur = q[i];
    if (cur === gy * MAP_W + gx) break;
    const cx = cur % MAP_W, cy = (cur - cx) / MAP_W;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (solidAt(nx, ny)) continue;
      if (dx && dy && (solidAt(cx + dx, cy) || solidAt(cx, cy + dy))) continue;
      const n = ny * MAP_W + nx;
      if (prev[n] !== -1) continue;
      prev[n] = cur;
      q.push(n);
    }
  }
  const goalI = gy * MAP_W + gx;
  if (prev[goalI] === -1) return null;
  const path: Pt[] = [];
  for (let n = goalI; n !== start; n = prev[n]) path.push({ x: (n % MAP_W) + 0.5, y: Math.floor(n / MAP_W) + 0.75 });
  return path.reverse();
}
