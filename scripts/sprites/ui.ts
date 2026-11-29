import { PixBuf, artRng } from "../../src/lib/sprites/pixbuf";
import { TIER_DEFS } from "../../src/lib/game/config";

const OUTLINE = "#140d08";

/** 24×24 nine-slice frame, slice = 8px. Wood or stone band, gold rivets, filled center. */
function frame(kind: "wood" | "stone", center: string | null): PixBuf {
  const b = new PixBuf(24, 24);
  const rnd = artRng(kind === "wood" ? 7 : 11);
  const base = kind === "wood" ? ["#7a4c2a", "#8f5c34", "#5e3a20", "#a16b3d"] : ["#5b6170", "#6c7384", "#464b58", "#7e8697"];
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++) {
      const inBand = x < 7 || y < 7 || x > 16 || y > 16;
      if (!inBand) continue;
      // grain/noise
      const r = rnd();
      let c = base[0];
      if (kind === "wood") c = (y + Math.floor(x / 3)) % 5 === 0 ? base[2] : r < 0.15 ? base[1] : base[0];
      else c = (x % 6 === 0 || y % 6 === 0) ? base[2] : r < 0.2 ? base[1] : base[0];
      b.set(x, y, c);
    }
  // bevel: light top/left, dark bottom/right on the outer band
  b.hline(1, 22, 1, base[3]);
  b.vline(1, 1, 22, base[3]);
  b.hline(1, 22, 22, base[2]);
  b.vline(22, 1, 22, base[2]);
  // outer outline
  b.hline(0, 23, 0, OUTLINE); b.hline(0, 23, 23, OUTLINE); b.vline(0, 0, 23, OUTLINE); b.vline(23, 0, 23, OUTLINE);
  // inner gold trim
  b.hline(6, 17, 6, "#c99a3b"); b.vline(6, 6, 17, "#c99a3b");
  b.hline(6, 17, 17, "#8a6420"); b.vline(17, 6, 17, "#8a6420");
  b.hline(7, 16, 7, OUTLINE); b.vline(7, 7, 16, OUTLINE); b.hline(7, 16, 16, OUTLINE); b.vline(16, 7, 16, OUTLINE);
  if (center) for (let y = 8; y < 16; y++) for (let x = 8; x < 16; x++) b.set(x, y, center);
  // rivets in the corners
  for (const [cx, cy] of [[3, 3], [20, 3], [3, 20], [20, 20]]) {
    b.rect(cx - 1, cy - 1, 3, 3, "#f2c94c");
    b.set(cx - 1, cy - 1, "#fff0b3");
    b.set(cx + 1, cy + 1, "#a77b1d");
    b.set(cx, cy + 1, "#a77b1d");
    b.set(cx + 1, cy, "#a77b1d");
  }
  return b;
}

/** 24×24 nine-slice parchment page with a rough dark edge. */
function parchment(): PixBuf {
  const b = new PixBuf(24, 24);
  const rnd = artRng(3);
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++) {
      const edge = Math.min(x, y, 23 - x, 23 - y);
      const r = rnd();
      let c = r < 0.12 ? "#dcc596" : r < 0.2 ? "#efdcb2" : "#e7d3a6";
      if (edge === 0) c = "#5a3d22";
      else if (edge === 1) c = r < 0.5 ? "#b8955f" : "#c7a56e";
      else if (edge === 2) c = r < 0.3 ? "#d4b885" : c;
      b.set(x, y, c);
    }
  return b;
}

/** 15×15 nine-slice item frame for a tier, slice = 5px. */
function itemFrame(color: string, glow: boolean): PixBuf {
  const b = new PixBuf(15, 15);
  b.rect(0, 0, 15, 15, OUTLINE);
  b.rect(1, 1, 13, 13, color);
  b.rect(2, 2, 11, 11, "#1e1a26");
  b.rect(3, 3, 9, 9, "#2a2433");
  b.set(1, 1, "#ffffff");
  if (glow) {
    b.set(2, 2, color);
    b.set(12, 12, color);
  }
  return b;
}

/** 24×12 title ribbon, slices 8px left/right. */
function ribbon(): PixBuf {
  const b = new PixBuf(24, 12);
  b.rect(2, 1, 20, 10, "#9b2c2c");
  b.hline(2, 21, 2, "#c94a4a");
  b.hline(2, 21, 9, "#6b1d1d");
  for (let y = 3; y < 9; y++) {
    b.set(0, y, "#7a2222"); b.set(1, y, "#7a2222"); b.set(22, y, "#7a2222"); b.set(23, y, "#7a2222");
  }
  b.set(0, 1, "#7a2222"); b.set(23, 1, "#7a2222"); b.set(0, 10, "#7a2222"); b.set(23, 10, "#7a2222");
  b.hline(2, 21, 0, OUTLINE); b.hline(2, 21, 11, OUTLINE);
  b.hline(3, 20, 4, "#f2c94c");
  return b;
}

export function buildUiSprites(): Record<string, PixBuf> {
  const out: Record<string, PixBuf> = {
    "ui/frame-wood.png": frame("wood", "#2b2433"),
    "ui/frame-stone.png": frame("stone", "#262a33"),
    "ui/frame-wood-open.png": frame("wood", null),
    "ui/parchment.png": parchment(),
    "ui/ribbon.png": ribbon(),
  };
  for (const t of TIER_DEFS) out[`ui/item-${t.id}.png`] = itemFrame(t.color, t.id === "legendary" || t.id === "mythic");
  out["ui/item-empty.png"] = itemFrame("#4a4155", false);
  return out;
}
