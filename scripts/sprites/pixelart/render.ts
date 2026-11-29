import { PixBuf, hex } from "../../../src/lib/sprites/pixbuf";
import type { MatrixSprite } from "./types";

export function validateSprite(s: MatrixSprite): string[] {
  const errs: string[] = [];
  for (const [name, rows] of Object.entries(s.frames)) {
    if (!rows) continue;
    if (rows.length !== s.size) errs.push(`${s.id}.${name}: ${rows.length} rows (needs ${s.size})`);
    rows.forEach((r, i) => {
      if (r.length !== s.size) errs.push(`${s.id}.${name} row ${i}: length ${r.length} (needs ${s.size})`);
      for (const ch of r) if (ch !== "." && !(ch in s.palette)) errs.push(`${s.id}.${name} row ${i}: unknown palette key '${ch}'`);
    });
  }
  for (const [k, v] of Object.entries(s.palette)) if (!/^#[0-9a-fA-F]{6}$/.test(v) || k === "." || k.length !== 1) errs.push(`${s.id}: bad palette entry ${k}=${v}`);
  return errs;
}

function frameBuf(s: MatrixSprite, rows: string[]): PixBuf {
  const b = new PixBuf(s.size, s.size);
  rows.forEach((r, y) => [...r].forEach((ch, x) => ch !== "." && b.set(x, y, s.palette[ch])));
  return b;
}

function bob(s: MatrixSprite, rows: string[]): PixBuf {
  // breathing: the upper 60% of the sprite drops by 1 px, feet stay planted
  const src = frameBuf(s, rows);
  const out = new PixBuf(s.size, s.size);
  const split = Math.round(s.size * 0.6);
  for (let y = 0; y < s.size; y++)
    for (let x = 0; x < s.size; x++) {
      const p = src.get(x, y);
      if (!p[3]) continue;
      out.set(x, y < split ? y + 1 : y, p);
    }
  return out;
}

function halo(s: MatrixSprite, b: PixBuf, rows: string[]) {
  if (!s.glow?.length) return;
  rows.forEach((r, y) =>
    [...r].forEach((ch, x) => {
      if (!s.glow!.includes(ch)) return;
      const [cr, cg, cb] = hex(s.palette[ch]);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]])
        if (!b.isSet(x + dx, y + dy)) b.set(x + dx, y + dy, [cr, cg, cb, dx && dy ? 50 : 90]);
    }),
  );
}

/** 4-frame sheet: idle, idle2 (or derived bob), attack, hurt (white flash). */
export function renderSheet(s: MatrixSprite): PixBuf {
  const S = s.size;
  const idle = frameBuf(s, s.frames.idle);
  halo(s, idle, s.frames.idle);
  const idle2 = s.frames.idle2 ? frameBuf(s, s.frames.idle2) : bob(s, s.frames.idle);
  halo(s, idle2, s.frames.idle2 ?? s.frames.idle);
  const attack = frameBuf(s, s.frames.attack);
  halo(s, attack, s.frames.attack);
  const hurt = frameBuf(s, s.frames.idle);
  for (let i = 0; i < hurt.data.length; i += 4)
    if (hurt.data[i + 3]) for (let k = 0; k < 3; k++) hurt.data[i + k] = Math.min(255, Math.round(hurt.data[i + k] * 0.35 + 255 * 0.65));
  const out = new PixBuf(S * 4, S);
  [idle, idle2, attack, hurt].forEach((f, i) => out.blit(f, i * S, 0));
  return out;
}
