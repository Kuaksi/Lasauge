/** Game logo (wordmark + app icon) from the hand-drawn rows in pixelart/logo.ts, if present. */
import fs from "node:fs";
import path from "node:path";
import { PixBuf, hex } from "../../src/lib/sprites/pixbuf";

type Art = { palette: Record<string, string>; rows: string[] };

function draw(art: Art, scale = 1, bg?: string, pad = 0): PixBuf {
  const w = Math.max(...art.rows.map((r) => r.length));
  const h = art.rows.length;
  const out = new PixBuf((w + pad * 2) * scale, (h + pad * 2) * scale);
  if (bg) out.rect(0, 0, out.width, out.height, hex(bg));
  art.rows.forEach((r, y) =>
    [...r].forEach((ch, x) => {
      const c = art.palette[ch];
      if (ch !== "." && c) out.rect((x + pad) * scale, (y + pad) * scale, scale, scale, hex(c));
    }),
  );
  return out;
}

export function buildLogoSprites(): Record<string, PixBuf> {
  const file = path.resolve(__dirname, "pixelart/logo.ts");
  if (!fs.existsSync(file)) return {};
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { logo, icon } = require(file) as { logo: Art; icon: Art };
  const out: Record<string, PixBuf> = { "ui/logo.png": draw(logo) };
  if (icon) {
    out["ui/logo-icon.png"] = draw(icon);
    // app / home-screen icons and favicon-size icon: the 32×32 badge scaled up crisply
    for (const size of [32, 180, 192, 512]) out[`icons/app-${size}.png`] = draw(icon, size / 32);
  }
  return out;
}
