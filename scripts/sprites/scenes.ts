import { PixBuf, artRng } from "../../src/lib/sprites/pixbuf";

const OUT = "#140d08";

function bricks(b: PixBuf, x0: number, y0: number, w: number, h: number, base: string[], seed: number) {
  const rnd = artRng(seed);
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      const row = Math.floor((y - y0) / 6);
      const off = row % 2 ? 6 : 0;
      const mortar = (y - y0) % 6 === 5 || (x - x0 + off) % 12 === 11;
      b.set(x, y, mortar ? base[2] : rnd() < 0.18 ? base[1] : base[0]);
    }
}

function torchSconce(b: PixBuf, x: number, y: number) {
  b.rect(x - 1, y, 3, 8, "#3a2614");
  b.rect(x - 2, y - 1, 5, 2, "#5e3a20");
  b.rect(x - 1, y + 8, 3, 2, "#2a2a33");
}

function pedestal(b: PixBuf, cx: number, top: number) {
  b.rect(cx - 18, top, 36, 4, "#8a8f9c");
  b.hline(cx - 18, cx + 17, top, "#b8bdc9");
  b.rect(cx - 15, top + 4, 30, 8, "#6c7181");
  b.rect(cx - 19, top + 12, 38, 4, "#5b6070");
  for (let x = cx - 14; x < cx + 14; x += 5) b.vline(x, top + 5, top + 10, "#575c6b");
  b.hline(cx - 19, cx + 18, top + 15, OUT);
}

export function guildHall(): PixBuf {
  const b = new PixBuf(96, 160);
  bricks(b, 0, 0, 96, 118, ["#3b3448", "#453d55", "#2a2434"], 5);
  // arch window with moonlight
  b.rect(38, 14, 20, 30, "#1a2240");
  b.ellipse(47, 16, 10, 6, "#1a2240");
  b.rect(39, 28, 18, 1, "#2a2434");
  b.vline(47, 10, 43, "#2a2434");
  b.set(51, 18, "#ffffff"); b.set(42, 22, "#c8d4ff"); b.set(53, 34, "#c8d4ff");
  // banners
  for (const [x, col, emb] of [[12, "#9b2c2c", "#f2c94c"], [72, "#2c4f9b", "#e6ebf2"]] as const) {
    b.rect(x, 20, 12, 34, col);
    b.rect(x - 1, 18, 14, 3, "#6b4426");
    for (let i = 0; i < 6; i++) b.vline(x + i * 2, 54, 56 + (i % 2), col);
    b.rect(x + 4, 30, 4, 8, emb);
    b.rect(x + 3, 32, 6, 2, emb);
  }
  torchSconce(b, 8, 64);
  torchSconce(b, 88, 64);
  // wooden floor
  for (let y = 118; y < 160; y++)
    for (let x = 0; x < 96; x++) {
      const plank = Math.floor((x + (Math.floor((y - 118) / 7) % 2) * 9) / 18);
      const edge = (x + (Math.floor((y - 118) / 7) % 2) * 9) % 18 === 0 || (y - 118) % 7 === 0;
      b.set(x, y, edge ? "#3a2614" : plank % 2 ? "#6b4426" : "#5e3a20");
    }
  b.hline(0, 95, 118, OUT);
  // rug
  b.rect(22, 136, 52, 14, "#7a2222");
  b.rect(24, 138, 48, 10, "#9b2c2c");
  b.hline(24, 71, 143, "#f2c94c");
  pedestal(b, 48, 122);
  return b;
}

export function townSquare(): PixBuf {
  const b = new PixBuf(96, 160);
  const rnd = artRng(9);
  // night sky gradient
  for (let y = 0; y < 90; y++) {
    const t = y / 90;
    const r = Math.round(18 + t * 30), g = Math.round(16 + t * 22), bl = Math.round(42 + t * 40);
    b.hline(0, 95, y, `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${bl.toString(16).padStart(2, "0")}`);
  }
  for (let i = 0; i < 40; i++) b.set(Math.floor(rnd() * 96), Math.floor(rnd() * 60), rnd() < 0.3 ? "#ffe08a" : "#ffffff");
  b.ellipse(76, 16, 7, 7, "#fff3c4");
  b.ellipse(79, 14, 6, 6, "#16142f");
  // far rooftops
  for (let x = 0; x < 96; x++) {
    const h = 62 + Math.round(Math.sin(x * 0.35) * 3 + (x % 17 < 6 ? -6 : 0));
    b.vline(x, h, 90, "#1d1a30");
  }
  // houses
  const house = (x: number, w: number, roof: string, wall: string, lit: boolean) => {
    b.rect(x, 70, w, 22, wall);
    for (let i = 0; i < w / 2 + 2; i++) b.hline(x - 2 + i, x + w + 1 - i, 69 - i, roof);
    b.rect(x + 3, 76, 5, 5, lit ? "#ffd36b" : "#2a2434");
    b.rect(x + w - 8, 76, 5, 5, lit ? "#ffb347" : "#2a2434");
    b.rect(x + Math.floor(w / 2) - 2, 83, 5, 9, "#3a2614");
  };
  house(2, 26, "#5a2a3a", "#4a4060", true);
  house(64, 30, "#2a3a5a", "#504668", true);
  house(34, 22, "#3a4a2a", "#463e58", false);
  // cobblestones
  for (let y = 92; y < 160; y++)
    for (let x = 0; x < 96; x++) {
      const cx = (x + (Math.floor(y / 4) % 2) * 3) % 6, cy = y % 4;
      b.set(x, y, cx === 0 || cy === 0 ? "#2f2b3a" : rnd() < 0.1 ? "#5c5670" : "#4a4559");
    }
  b.hline(0, 95, 92, OUT);
  // quest board
  b.rect(66, 100, 2, 28, "#3a2614");
  b.rect(88, 100, 2, 28, "#3a2614");
  b.rect(63, 98, 30, 18, "#6b4426");
  b.rect(62, 96, 32, 3, "#4a2e1a");
  b.rect(65, 101, 26, 13, "#8f5c34");
  for (const [px, py, col] of [[67, 102, "#f6ead0"], [74, 103, "#e7d3a6"], [82, 102, "#f6ead0"], [70, 108, "#ffe08a"], [80, 108, "#e7d3a6"]] as const) b.rect(px, py, 6, 5, col);
  // lamp posts
  for (const x of [10, 52]) {
    b.rect(x, 104, 2, 24, "#24202e");
    b.rect(x - 2, 100, 6, 5, "#3a3448");
    b.rect(x - 1, 101, 4, 3, "#ffd36b");
  }
  // well
  b.ellipse(30, 128, 10, 4, "#5b6070");
  b.ellipse(30, 127, 8, 3, "#1a1626");
  b.rect(20, 128, 21, 8, "#6c7181");
  for (let x = 21; x < 41; x += 5) b.vline(x, 129, 135, "#575c6b");
  return b;
}

/** 16×16 cat, 4 walk frames + 2 sit frames in a row. */
export function cat(): PixBuf {
  const b = new PixBuf(16 * 6, 16);
  for (let f = 0; f < 6; f++) {
    const o = f * 16;
    const sit = f >= 4;
    const body = "#3a3448", dark = "#24202e";
    if (sit) {
      b.rect(o + 5, 8, 6, 7, body);
      b.rect(o + 9, 5, 5, 5, body);
      b.set(o + 9, 4, body); b.set(o + 13, 4, body);
      b.set(o + 11, 7, "#ffe066"); b.set(o + 13, 7, "#ffe066");
      b.line(o + 5, 14, o + 2, 11 - (f - 4), dark);
    } else {
      const step = f % 2;
      b.rect(o + 3, 8, 9, 4, body);
      b.rect(o + 10, 5, 5, 5, body);
      b.set(o + 10, 4, body); b.set(o + 14, 4, body);
      b.set(o + 12, 7, "#ffe066"); b.set(o + 14, 7, "#ffe066");
      b.vline(o + 4 + step, 12, 14, dark); b.vline(o + 6 - step, 12, 14, body);
      b.vline(o + 9 + step, 12, 14, dark); b.vline(o + 11 - step, 12, 14, body);
      b.line(o + 3, 9, o + 1, 5 + step, dark);
    }
  }
  b.outline("#0b0a14");
  return b;
}

export function buildSceneSprites(): Record<string, PixBuf> {
  return { "scenes/guild-hall.png": guildHall(), "scenes/town-square.png": townSquare(), "scenes/cat.png": cat() };
}
