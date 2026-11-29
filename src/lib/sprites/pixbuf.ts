/** Tiny RGBA pixel buffer used by the build-time sprite generator. */
export type RGBA = [number, number, number, number];

export function hex(c: string, alpha = 255): RGBA {
  const h = c.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((x) => x + x).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, alpha];
}

export class PixBuf {
  readonly data: Uint8Array;
  constructor(readonly width: number, readonly height: number) {
    this.data = new Uint8Array(width * height * 4);
  }

  set(x: number, y: number, c: RGBA | string | null) {
    if (c === null) return;
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const rgba = typeof c === "string" ? hex(c) : c;
    const i = (y * this.width + x) * 4;
    if (rgba[3] === 255) {
      this.data[i] = rgba[0];
      this.data[i + 1] = rgba[1];
      this.data[i + 2] = rgba[2];
      this.data[i + 3] = 255;
      return;
    }
    const a = rgba[3] / 255;
    const da = this.data[i + 3] / 255;
    const outA = a + da * (1 - a);
    if (outA === 0) return;
    for (let k = 0; k < 3; k++) this.data[i + k] = Math.round((rgba[k] * a + this.data[i + k] * da * (1 - a)) / outA);
    this.data[i + 3] = Math.round(outA * 255);
  }

  get(x: number, y: number): RGBA {
    const i = (y * this.width + x) * 4;
    return [this.data[i], this.data[i + 1], this.data[i + 2], this.data[i + 3]];
  }

  isSet(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    return this.data[(y * this.width + x) * 4 + 3] > 0;
  }

  rect(x: number, y: number, w: number, h: number, c: RGBA | string) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }

  hline(x0: number, x1: number, y: number, c: RGBA | string) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, y, c);
  }

  vline(x: number, y0: number, y1: number, c: RGBA | string) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) this.set(x, y, c);
  }

  line(x0: number, y0: number, x1: number, y1: number, c: RGBA | string) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, c: RGBA | string) {
    for (let y = -ry; y <= ry; y++)
      for (let x = -rx; x <= rx; x++)
        if ((x * x) / (rx * rx + 0.01) + (y * y) / (ry * ry + 0.01) <= 1) this.set(cx + x, cy + y, c);
  }

  /** Draw a 1px outline around every opaque pixel (on transparent neighbours). */
  outline(c: RGBA | string) {
    const mask = new Uint8Array(this.width * this.height);
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) if (this.isSet(x, y)) mask[y * this.width + x] = 1;
    const at = (x: number, y: number) => x >= 0 && y >= 0 && x < this.width && y < this.height && mask[y * this.width + x] === 1;
    for (let y = 0; y < this.height; y++)
      for (let x = 0; x < this.width; x++)
        if (!at(x, y) && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) this.set(x, y, c);
  }

  /** Paste another buffer at (dx, dy), optionally mirrored horizontally. */
  blit(src: PixBuf, dx: number, dy: number, flip = false) {
    for (let y = 0; y < src.height; y++)
      for (let x = 0; x < src.width; x++) {
        const p = src.get(flip ? src.width - 1 - x : x, y);
        if (p[3] > 0) this.set(dx + x, dy + y, p);
      }
  }
}

/** Seeded PRNG for repeatable art. */
export function artRng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
