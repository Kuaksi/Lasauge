/**
 * Caponera — the Nicaraguan three-wheeled mototaxi (motorbike front welded to a little passenger cab under a flat
 * canopy). Glossy red body with yellow pinstripes, a blue-white-blue roof band (flag colours), colourful flecos
 * (fringe) hanging off the roof, chrome bits, black tyres and an "AERD" plate on the back.
 *
 * Every view is a 64×64 frame in the hero's frame space (chibi body at x 16–47, y 32–63, feet on row 61), split in
 * two layers so the hero sits in the driver's seat: BACK (drawn behind the hero: roof, poles, cab interior, far wheel)
 * and FRONT (drawn over the hero: body panels, near wheels, handlebars — hides the legs, keeps head + chest visible).
 * Views: side (facing right; mirror for left), front (driving toward the viewer), back (driving away), + a 24×24 icon.
 * Each part is drawn into its own buffer and outlined (like decor.ts), so parts get clean dark edges. Light from the
 * top-left, no anti-aliasing.
 */
import { PixBuf, type RGBA } from "../../../src/lib/sprites/pixbuf";

type C = string | RGBA;
const S = 64;
const OUT = "#4a2a26";

const RED = { hi: "#ff9a86", light: "#f4584a", base: "#d8323a", dark: "#a81e30", deep: "#701428", out: "#4a1622" };
const GOLD = { hi: "#fff2a0", base: "#ffd03a", dark: "#d89a1c" };
const BLUE = { light: "#6cb6f2", base: "#2f84dc", dark: "#1d5aae" };
const WHITE = { hi: "#ffffff", base: "#eaf0f6", dark: "#bccadc" };
const CHROME = { hi: "#ffffff", light: "#d8e0ea", base: "#a0acbe", dark: "#68708a", out: "#363248" };
const TYRE = { light: "#5e5866", base: "#3c3644", dark: "#26212c", out: "#16121a" };
const SEAT = { light: "#7a6674", base: "#54424e", dark: "#3a2c36", out: "#22181e" };
const LAMP = { hi: "#ffffff", base: "#fff2a8", dark: "#f0c450" };
const TAIL = { hi: "#ffc0a8", base: "#ff4a3a", dark: "#b8202a" };
const INSIDE = { base: "#5a2430", dark: "#3e1824" };
const FLECOS = ["#ff4a5a", "#ffd23a", "#4cc85a", "#3a9cf0", "#f070d0", "#ff9a2a", "#ffffff"];

const part = (w = S, h = S) => new PixBuf(w, h);
function place(layer: PixBuf, p: PixBuf, outline: C | null = OUT) {
  if (outline) p.outline(outline);
  layer.blit(p, 0, 0);
}
/** Fill an ellipse; `col` gets the normalised offset (nx, ny ∈ −1..1) and e = nx²+ny². */
function fillE(b: PixBuf, cx: number, cy: number, rx: number, ry: number, col: (nx: number, ny: number, e: number, x: number, y: number) => C | null) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, e = nx * nx + ny * ny;
      if (e > 1) continue;
      const c = col(nx, ny, e, x, y);
      if (c !== null) b.set(x, y, c);
    }
}
function fill(b: PixBuf, x0: number, y0: number, x1: number, y1: number, col: (x: number, y: number) => C | null) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const c = col(x, y);
    if (c !== null) b.set(x, y, c);
  }
}

// ── shared pieces ──────────────────────────────────────────────────────────────────────────────────────────────

/** A wheel seen from the side: tyre ring, dark rim, chrome hub; `far` = darker (the wheel on the far side). */
function wheelSide(b: PixBuf, cx: number, cy: number, r: number, far = false) {
  fillE(b, cx, cy, r, r, (nx, ny, e) => {
    const l = nx + ny;
    const d = Math.sqrt(e);
    if (d > 0.62) return far ? (l < -0.6 ? TYRE.base : TYRE.dark) : l < -0.7 ? TYRE.light : l < 0.5 ? TYRE.base : TYRE.dark;
    if (d > 0.42) return far ? CHROME.dark : l < 0 ? CHROME.base : CHROME.dark;
    return far ? CHROME.base : l < -0.2 ? CHROME.hi : CHROME.light;
  });
}
/** A wheel seen head-on (front/back views): a rounded upright slab of tyre, lit from the left. */
function wheelOn(b: PixBuf, x0: number, y0: number, w: number, h: number, far = false) {
  fill(b, x0, y0, x0 + w - 1, y0 + h - 1, (x, y) => {
    const cornerT = (y === y0 || y === y0 + h - 1) && (x === x0 || x === x0 + w - 1);
    if (cornerT) return null;
    const rx = (x - x0) / Math.max(1, w - 1);
    if (y === y0 + h - 1) return TYRE.dark;
    if (far) return rx < 0.35 ? TYRE.base : TYRE.dark;
    return rx < 0.3 ? TYRE.light : rx < 0.75 ? TYRE.base : TYRE.dark;
  });
  // tread marks
  for (let y = y0 + 2; y < y0 + h - 1; y += 2) b.set(x0 + Math.floor(w / 2), y, TYRE.dark);
}
/** Vertical roof pole (1px chrome; the outline makes it 3px). */
function pole(b: PixBuf, x: number, y0: number, y1: number) {
  for (let y = y0; y <= y1; y++) b.set(x, y, (y - y0) % 7 === 1 ? CHROME.hi : CHROME.light);
}
/** Colourful hanging fringe under a roof edge, from x0 to x1, starting at row y (no outline — thin threads). */
function flecos(b: PixBuf, x0: number, x1: number, y: number, seed = 0) {
  for (let x = x0; x <= x1; x++) {
    const k = (x + seed) % FLECOS.length;
    const len = (x + seed) % 3 === 0 ? 3 : (x + seed) % 3 === 1 ? 2 : 4;
    const c = FLECOS[k];
    for (let j = 0; j < len; j++) b.set(x, y + j, c);
    // little bead / knot at the tip
    b.set(x, y + len, (x + seed) % 2 === 0 ? FLECOS[(k + 3) % FLECOS.length] : null);
  }
}
/** Tiny 3×5 pixel font for the plate. */
const FONT: Record<string, string[]> = {
  A: ["###", "#.#", "###", "#.#", "#.#"],
  E: ["###", "#..", "##.", "#..", "###"],
  R: ["##.", "#.#", "##.", "#.#", "#.#"],
  D: ["##.", "#.#", "#.#", "#.#", "##."],
};
function text(b: PixBuf, s: string, x: number, y: number, c: C) {
  [...s].forEach((ch, i) => FONT[ch]?.forEach((row, ry) => [...row].forEach((p, rx) => p === "#" && b.set(x + i * 4 + rx, y + ry, c))));
}

/**
 * The flat canopy roof seen from the front/back: a thin white top surface with blue stripes, and a
 * blue-white-blue front edge band, spanning x0..x1, top row y.
 */
function roofOn(b: PixBuf, x0: number, x1: number, y: number) {
  const p = part();
  const mid = (x0 + x1) / 2;
  // top surface (seen slightly from above): rows y..y+1, inset by one at the ends
  fill(p, x0 + 2, y, x1 - 2, y + 1, (x, yy) => {
    const stripe = Math.abs(x - mid) < 3.5 ? "w" : Math.abs(x - mid) < 9.5 ? "b" : "w";
    if (stripe === "b") return yy === y ? BLUE.light : BLUE.base;
    return yy === y ? WHITE.hi : WHITE.base;
  });
  // edge band: blue / white / blue
  fill(p, x0, y + 2, x1, y + 5, (x, yy) => {
    const r = yy - y - 2;
    const edge = x === x0 || x === x1;
    if (r === 0) return edge ? BLUE.base : BLUE.light;
    if (r === 1) return BLUE.base;
    if (r === 2) return x < x0 + 2 ? WHITE.base : WHITE.hi;
    return x > x1 - 3 ? BLUE.dark : BLUE.base;
  });
  fill(p, x0, y + 6, x1, y + 6, () => BLUE.dark);
  // light sheen on the top-left
  p.set(x0 + 3, y, WHITE.hi);
  p.set(x0 + 1, y + 3, BLUE.light);
  place(b, p);
  flecos(b, x0, x1, y + 8, 0);
}

// ── SIDE view (facing right) ─────────────────────────────────────────────────────────────────────────────────

const SIDE = { roofX0: 3, roofX1: 47, roofY: 24, rearWheel: [12, 58] as const, frontWheel: [52, 58] as const };

function sideBack(): PixBuf {
  const L = part();
  // far rear wheel (peeks out behind the near one, a bit further back)
  { const p = part(); wheelSide(p, SIDE.rearWheel[0] + 3, SIDE.rearWheel[1] - 1, 5, true); place(L, p, TYRE.out); }
  // poles: rear corner, and the front post by the windscreen
  { const p = part(); pole(p, 5, 30, 50); pole(p, 44, 30, 50); place(L, p, CHROME.out); }
  // cab interior + bench backrest (behind the driver)
  {
    const p = part();
    fill(p, 5, 41, 22, 53, (x, y) => (y < 44 ? null : x < 9 ? INSIDE.dark : INSIDE.base));
    // tall padded backrest at the rear of the cab, rows 39..50
    fill(p, 7, 40, 10, 50, (x, y) => (y === 40 ? SEAT.light : x === 7 ? SEAT.light : x === 10 ? SEAT.dark : (y - 40) % 3 === 2 ? SEAT.dark : SEAT.base));
    // seat cushion
    fill(p, 10, 46, 21, 48, (x, y) => (y === 46 ? SEAT.light : y === 48 ? SEAT.dark : SEAT.base));
    // driver's saddle (under the hero)
    fill(p, 24, 52, 38, 54, (x, y) => (y === 52 ? SEAT.light : SEAT.base));
    place(L, p);
  }
  // roof: side profile — white top surface, flag band below, rounded front edge
  {
    const p = part();
    const { roofX0: x0, roofX1: x1, roofY: y } = SIDE;
    fill(p, x0 + 1, y, x1 - 1, y + 1, (x, yy) => (yy === y ? (x < x0 + 8 ? WHITE.hi : WHITE.base) : WHITE.dark));
    fill(p, x0, y + 2, x1, y + 5, (x, yy) => {
      const r = yy - y - 2;
      if (r === 0) return BLUE.light;
      if (r === 1) return BLUE.base;
      if (r === 2) return x < x0 + 6 ? WHITE.hi : WHITE.base;
      return BLUE.dark;
    });
    // little sun-visor lip curving down at the front
    fill(p, x1 + 1, y + 3, x1 + 2, y + 6, (x, yy) => (yy === y + 6 && x === x1 + 2 ? null : x === x1 + 2 ? BLUE.dark : BLUE.base));
    p.set(x0 + 2, y + 2, WHITE.hi);
    place(L, p);
    flecos(L, x0, x1 + 1, y + 7, 2);
  }
  // tiny Nicaraguan pennant on the rear pole
  {
    const p = part();
    fill(p, 1, 31, 4, 33, (x, y) => (y === 32 ? WHITE.hi : BLUE.base));
    p.set(2, 32, "#ffd03a");
    place(L, p);
  }
  return L;
}

function sideFront(): PixBuf {
  const L = part();
  const [rwx, rwy] = SIDE.rearWheel;
  const [fwx, fwy] = SIDE.frontWheel;
  // exhaust pipe + engine under the driver
  {
    const p = part();
    fill(p, 14, 61, 34, 61, (x) => (x < 16 ? CHROME.dark : CHROME.light));
    p.set(14, 60, CHROME.dark);
    fill(p, 28, 58, 40, 61, (x, y) => (y === 58 ? CHROME.light : (x - 28) % 3 === 0 ? CHROME.dark : CHROME.base));
    place(L, p, CHROME.out);
  }
  // cab side panel: tall at the passenger section, dips at the driver, sweeps forward into the bike frame
  {
    const p = part();
    const top = (x: number) => (x <= 6 ? 41 : x <= 20 ? 47 : x <= 24 ? 47 + (x - 20) * 2 : 55);
    fill(p, 3, 41, 42, 59, (x, y) => {
      const t = top(x);
      if (y < Math.round(t)) return null;
      // rounded rear corners
      if (x === 3 && (y <= 42 || y >= 58)) return null;
      if (x === 6 && y === 41) return null;
      // wheel arch over the rear wheel
      const dx = x + 0.5 - rwx, dy = y + 0.5 - rwy;
      if (dx * dx + dy * dy < 6.6 * 6.6) return null;
      const r = y - Math.round(t);
      if (r === 0 || (x === 7 && y < 47)) return x < 14 ? RED.hi : RED.light;
      if (y === 59) return RED.deep;
      if (y === 58) return RED.dark;
      return x < 6 ? RED.light : RED.base;
    });
    // yellow pinstripe with a little curl at the front
    for (let x = 5; x <= 38; x++) {
      const y = x <= 20 ? 50 : x <= 23 ? 50 + Math.round((x - 20) * 2) : 57;
      const dx = x + 0.5 - rwx, dy = y + 0.5 - rwy;
      if (dx * dx + dy * dy < 6.6 * 6.6) continue;
      p.set(x, y, GOLD.base);
    }
    p.set(39, 56, GOLD.base); p.set(40, 55, GOLD.base); p.set(41, 56, GOLD.base);
    // a second, thin stripe low on the panel
    
    // shine on the rear quarter
    p.set(5, 49, RED.hi); p.set(6, 49, RED.hi); p.set(5, 50, RED.hi);
    // chrome trim along the arch
    for (let a = Math.PI * 1.0; a <= Math.PI * 2.0; a += 0.08) {
      const x = Math.round(rwx - 0.5 + Math.cos(a) * 7), y = Math.round(rwy - 0.5 + Math.sin(a) * 7);
      if (y <= 59) p.set(x, y, y < rwy - 4 ? CHROME.light : CHROME.base);
    }
    place(L, p, RED.out);
  }
  // near rear wheel
  { const p = part(); wheelSide(p, rwx, rwy, 5); place(L, p, TYRE.out); }
  // motorbike front: fork, front fender, cowl + headlight, handlebar
  {
    const p = part();
    // fork legs (chrome), from cowl to hub
    p.line(47, 48, fwx, fwy, CHROME.light);
    p.line(48, 48, fwx + 1, fwy - 1, CHROME.base);
    place(L, p, CHROME.out);
  }
  { const p = part(); wheelSide(p, fwx, fwy, 5); place(L, p, TYRE.out); }
  {
    // front fender hugging the top of the wheel
    const p = part();
    for (let a = Math.PI * 1.05; a <= Math.PI * 1.95; a += 0.05) {
      for (const rr of [6, 7]) {
        const x = Math.round(fwx - 0.5 + Math.cos(a) * rr), y = Math.round(fwy - 0.5 + Math.sin(a) * rr);
        p.set(x, y, rr === 7 ? (a < Math.PI * 1.5 ? RED.light : RED.base) : RED.dark);
      }
    }
    place(L, p, RED.out);
  }
  {
    // frame tube joining the cab to the steering head
    const p = part();
    fill(p, 40, 52, 46, 57, (x, y) => {
      if (y < 52 + Math.max(0, 43 - x)) return null;
      if (x > 44 && y > 55) return null;
      return y === 52 + Math.max(0, 43 - x) ? RED.light : y >= 56 ? RED.dark : RED.base;
    });
    // steering cowl (red nose) around the headlight
    fillE(p, 48.5, 47.5, 4, 4, (nx, ny) => (nx + ny < -0.9 ? RED.hi : nx + ny < 0 ? RED.light : nx + ny < 0.9 ? RED.base : RED.dark));
    place(L, p, RED.out);
  }
  {
    // round headlight facing right, chrome rim
    const p = part();
    fillE(p, 52, 46.5, 2.5, 2.5, (nx, ny, e) => (e > 0.55 ? (nx < 0 ? CHROME.light : CHROME.base) : nx + ny < -0.2 ? LAMP.hi : LAMP.base));
    place(L, p, CHROME.out);
  }
  {
    // handlebar: from the cowl top back toward the driver's hands, black grip, little mirror
    const p = part();
    p.line(47, 44, 41, 52, CHROME.light);
    p.set(48, 44, CHROME.light);
    fill(p, 39, 52, 40, 53, () => SEAT.dark);
    place(L, p, CHROME.out);
  }
  return L;
}

// ── FRONT view (driving toward the viewer) ───────────────────────────────────────────────────────────────────

function frontBack(): PixBuf {
  const L = part();
  // rear wheels at the far corners (further back, so a little higher than the front wheel)
  { const p = part(); wheelOn(p, 4, 50, 5, 10, true); wheelOn(p, 55, 50, 5, 10, true); place(L, p, TYRE.out); }
  // cab: the wide red tub behind the driver (one shade darker — it's further away), bench backrest inside
  {
    const p = part();
    // interior shadow above the bench
    fill(p, 9, 40, 54, 46, (x) => (x < 12 || x > 51 ? INSIDE.dark : INSIDE.base));
    // bench backrest (black leather, tufted)
    fill(p, 11, 38, 52, 45, (x, y) => {
      if ((x === 11 || x === 52) && y === 38) return null;
      if (y === 38) return SEAT.light;
      if (y === 45) return SEAT.dark;
      return (x - 11) % 7 === 0 ? SEAT.dark : x < 14 ? SEAT.light : SEAT.base;
    });
    fill(p, 6, 46, 57, 56, (x, y) => {
      if ((x === 6 || x === 57) && y === 46) return null;
      if (y === 46) return x < 20 ? RED.hi : RED.light;
      if (y >= 55) return RED.deep;
      return x < 9 ? RED.base : x > 54 ? RED.deep : RED.dark;
    });
    // pinstripe across the cab front
    for (let x = 7; x <= 56; x++) p.set(x, 48, GOLD.dark);
    place(L, p, RED.out);
  }
  // poles at the cab's front corners
  { const p = part(); pole(p, 7, 31, 45); pole(p, 56, 31, 45); place(L, p, CHROME.out); }
  roofOn(L, 3, 60, 23);
  return L;
}

function frontFront(): PixBuf {
  const L = part();
  const cx = 32; // the hero is symmetric about x 31.5, so "centre" is the 31|32 seam
  // front wheel (bottom centre), under the fender
  { const p = part(); wheelOn(p, cx - 3, 58, 6, 6); place(L, p, TYRE.out); }
  // fork legs either side of the wheel
  { const p = part(); p.vline(cx - 5, 56, 61, CHROME.light); p.vline(cx + 4, 56, 61, CHROME.base); place(L, p, CHROME.out); }
  // leg shield / front fairing covering the legs: red, rounded shoulders, tapering to the fender
  {
    const p = part();
    fill(p, 20, 52, 43, 59, (x, y) => {
      const dx = Math.abs(x + 0.5 - cx);
      const half = y === 52 ? 9 : y <= 56 ? 11.5 : 11.5 - (y - 56) * 2.5;
      if (dx > half) return null;
      if (y === 52 || (y === 53 && dx > 9)) return x < cx ? RED.hi : RED.light;
      if (y >= 58) return x < cx ? RED.dark : RED.deep;
      return x < 23 ? RED.light : x > 40 ? RED.dark : RED.base;
    });
    // gold pinstripe framing the headlight
    for (let x = 21; x <= 42; x++) if (Math.abs(x + 0.5 - cx) > 4.5) p.set(x, 55, GOLD.base);
    p.set(21, 54, GOLD.base); p.set(42, 54, GOLD.base);
    place(L, p, RED.out);
  }
  {
    // round headlight in a chrome bezel, centre of the fairing
    const p = part();
    fillE(p, cx, 55.5, 3, 3, (nx, ny, e) => (e > 0.5 ? (nx + ny < 0 ? CHROME.hi : CHROME.base) : nx + ny < -0.3 ? LAMP.hi : nx + ny < 0.5 ? LAMP.base : LAMP.dark));
    place(L, p, CHROME.out);
  }
  // indicator lights on the fairing shoulders
  L.set(23, 53, "#ffb030"); L.set(40, 53, "#ffb030");
  // handlebars across the chest (row 51) with black grips and round mirrors
  {
    const p = part();
    p.hline(19, 44, 51, CHROME.light);
    p.hline(22, 41, 51, CHROME.light);
    fill(p, 16, 50, 18, 51, () => SEAT.dark);
    fill(p, 45, 50, 47, 51, () => SEAT.dark);
    // mirror stalks
    p.line(20, 50, 18, 46, CHROME.base);
    p.line(43, 50, 45, 46, CHROME.base);
    place(L, p, CHROME.out);
  }
  {
    const p = part();
    fillE(p, 17.5, 44.5, 1.6, 1.6, (nx) => (nx < 0 ? CHROME.hi : CHROME.light));
    fillE(p, 45.5, 44.5, 1.6, 1.6, (nx) => (nx < 0 ? CHROME.light : CHROME.base));
    place(L, p, CHROME.out);
  }
  return L;
}

// ── BACK view (driving away) ─────────────────────────────────────────────────────────────────────────────────

function backBack(): PixBuf {
  const L = part();
  // cab interior seen over the rear bench
  {
    const p = part();
    fill(p, 12, 41, 51, 53, (x) => (x < 15 || x > 48 ? INSIDE.dark : INSIDE.base));
    place(L, p);
  }
  {
    // red cab side walls framing the interior, with a pinstripe
    const p = part();
    for (const [x0, x1] of [[6, 11], [52, 57]] as const)
      fill(p, x0, 41, x1, 54, (x, y) => {
        if (y === 41) return x < 20 ? RED.hi : RED.light;
        const left = x0 < 30;
        if (y === 45) return GOLD.base;
        return left ? (x === x0 ? RED.light : RED.base) : x === x1 ? RED.deep : RED.dark;
      });
    place(L, p, RED.out);
  }
  {
    // the bike's handlebar + mirrors beyond the driver
    const p = part();
    p.hline(17, 46, 49, CHROME.base);
    fill(p, 15, 48, 16, 49, () => SEAT.dark);
    fill(p, 47, 48, 48, 49, () => SEAT.dark);
    p.line(19, 48, 18, 45, CHROME.dark); p.line(44, 48, 45, 45, CHROME.dark);
    fillE(p, 17.5, 43.5, 1.6, 1.6, () => SEAT.base);
    fillE(p, 45.5, 43.5, 1.6, 1.6, () => SEAT.base);
    place(L, p, CHROME.out);
  }
  { const p = part(); pole(p, 7, 31, 40); pole(p, 56, 31, 40); place(L, p, CHROME.out); }
  roofOn(L, 3, 60, 23);
  return L;
}

function backFront(): PixBuf {
  const L = part();
  // a peek of the front wheel under the cab, centre
  { const p = part(); wheelOn(p, 29, 60, 6, 4, true); place(L, p, TYRE.out); }
  // rear wheels at the sides
  { const p = part(); wheelOn(p, 2, 53, 6, 11); wheelOn(p, 56, 53, 6, 11); place(L, p, TYRE.out); }
  // rear bench top (passenger seat back) behind the hero's shoulders
  {
    const p = part();
    fill(p, 8, 52, 55, 54, (x, y) => (y === 52 ? (x < 20 ? SEAT.light : SEAT.base) : SEAT.dark));
    place(L, p, SEAT.out);
  }
  // rear panel
  {
    const p = part();
    fill(p, 6, 54, 57, 61, (x, y) => {
      if ((x === 6 || x === 57) && y === 61) return null;
      if (y === 54) return x < 22 ? RED.hi : RED.light;
      if (y === 61) return RED.deep;
      if (y === 60) return RED.dark;
      return x < 9 ? RED.light : x > 54 ? RED.dark : RED.base;
    });
    // pinstripes either side of the plate
    for (let x = 8; x <= 21; x++) p.set(x, 56, GOLD.base);
    for (let x = 42; x <= 55; x++) p.set(x, 56, GOLD.base);
    place(L, p, RED.out);
  }
  // taillights at the corners
  {
    const p = part();
    fill(p, 8, 57, 10, 58, (x, y) => (x === 8 && y === 57 ? TAIL.hi : y === 58 ? TAIL.dark : TAIL.base));
    fill(p, 53, 57, 55, 58, (x, y) => (x === 53 && y === 57 ? TAIL.hi : y === 58 ? TAIL.dark : TAIL.base));
    place(L, p);
  }
  // licence plate "AERD": white plate, blue top band (Nicaraguan plates have a blue header), dark letters
  {
    const p = part();
    fill(p, 23, 55, 40, 62, (x, y) => (y === 55 ? BLUE.base : y === 62 ? WHITE.dark : WHITE.hi));
    text(p, "AERD", 24, 57, "#2a2238");
    place(L, p);
  }
  // bumper bar
  { const p = part(); p.hline(9, 22, 62, CHROME.light); p.hline(41, 54, 62, CHROME.base); place(L, p, CHROME.out); }
  return L;
}

// ── ICON (24×24, side view of the whole caponera) ────────────────────────────────────────────────────────────

function icon(): PixBuf {
  const L = new PixBuf(24, 24);
  const p = () => new PixBuf(24, 24);
  // poles
  { const q = p(); q.vline(2, 7, 12, CHROME.light); q.vline(15, 7, 14, CHROME.light); place(L, q, CHROME.out); }
  // roof: white top, blue / white / blue band
  {
    const q = p();
    fill(q, 1, 2, 18, 5, (x, y) => (y === 2 ? (x < 7 ? WHITE.hi : WHITE.base) : y === 3 ? BLUE.light : y === 4 ? WHITE.hi : BLUE.dark));
    q.set(19, 4, BLUE.base); q.set(19, 5, BLUE.dark);
    place(L, q);
    for (let x = 1; x <= 19; x++) {
      if (x === 2 || x === 15) continue;
      L.set(x, 7, FLECOS[x % FLECOS.length]);
      if (x % 2 === 1) L.set(x, 8, FLECOS[x % FLECOS.length]);
    }
  }
  // bench backrest
  { const q = p(); fill(q, 4, 9, 5, 13, (x, y) => (y === 9 || x === 4 ? SEAT.light : SEAT.base)); place(L, q); }
  // cab body: tall rear wall, passenger side, low driver section
  {
    const q = p();
    fill(q, 1, 9, 16, 18, (x, y) => {
      const top = x <= 2 ? 9 : x <= 9 ? 12 : 14;
      if (y < top) return null;
      if (x === 1 && (y === 9 || y === 18)) return null;
      const dx = x + 0.5 - 5, dy = y + 0.5 - 19;
      if (dx * dx + dy * dy < 12) return null;
      if (y === top) return RED.hi;
      return y >= 17 ? RED.dark : x === 1 ? RED.light : RED.base;
    });
    for (let x = 9; x <= 15; x++) q.set(x, 15, GOLD.base);
    q.set(2, 13, GOLD.base); q.set(3, 13, GOLD.base); q.set(8, 14, GOLD.base);
    // frame to the bike nose
    fill(q, 16, 14, 17, 15, (x, y) => (y === 14 ? RED.light : RED.base));
    fillE(q, 18, 12.5, 2, 2, (nx, ny) => (nx + ny < -0.4 ? RED.hi : nx + ny < 0.6 ? RED.base : RED.dark));
    place(L, q, RED.out);
  }
  // wheels + front fender
  { const q = p(); wheelSide(q, 5, 19, 3); wheelSide(q, 19.5, 19, 3); place(L, q, TYRE.out); }
  {
    const q = p();
    fill(q, 17, 15, 21, 15, (x) => (x < 19 ? RED.light : RED.base));
    q.set(16, 16, RED.dark); q.set(22, 16, RED.dark);
    place(L, q, RED.out);
  }
  // the headlight in a chrome rim on the nose
  {
    const q = p();
    fillE(q, 20, 12.5, 1.6, 1.6, (nx, ny, e) => (e > 0.6 ? CHROME.light : nx + ny < 0 ? LAMP.hi : LAMP.base));
    place(L, q, CHROME.out);
  }
  return L;
}

export function buildCaponeraSprites(): Record<string, PixBuf> {
  return {
    "town/caponera-side-back.png": sideBack(),
    "town/caponera-side-front.png": sideFront(),
    "town/caponera-front-back.png": frontBack(),
    "town/caponera-front-front.png": frontFront(),
    "town/caponera-back-back.png": backBack(),
    "town/caponera-back-front.png": backFront(),
    "icons/caponera.png": icon(),
  };
}
