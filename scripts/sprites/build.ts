/** Generate all placeholder pixel-art PNGs into public/sprites. Run: pnpm sprites */
import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";
import type { PixBuf } from "../../src/lib/sprites/pixbuf";
import { buildHeroSprites } from "./hero";
import { buildHandHeroSprites } from "./pixelart/hero/build";
import { buildIconSprites } from "./icons";
import { HAND_SIZES, MONSTER_SIZES, buildMonsterSprites } from "./monsters";
import { buildSceneSprites } from "./scenes";
import { buildUiSprites } from "./ui";

const OUT = path.resolve(__dirname, "../../public/sprites");

function write(rel: string, buf: PixBuf) {
  const png = new PNG({ width: buf.width, height: buf.height });
  png.data = Buffer.from(buf.data);
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, PNG.sync.write(png));
}

const groups: Record<string, () => Record<string, PixBuf>> = { ui: buildUiSprites, hero: () => ({ ...buildHeroSprites(), ...buildHandHeroSprites() }), scenes: buildSceneSprites, icons: buildIconSprites, monsters: buildMonsterSprites };

async function main() {
  let count = 0;
  for (const [name, build] of Object.entries(groups)) {
    const files = build();
    for (const [rel, buf] of Object.entries(files)) {
      write(rel, buf);
      count++;
    }
    console.log(`${name}: ${Object.keys(files).length} sprites`);
  }
  const sizes = { ...MONSTER_SIZES, ...HAND_SIZES };
  fs.writeFileSync(path.resolve(__dirname, "../../src/lib/sprites/monster-sizes.json"), JSON.stringify(sizes, null, 1) + "\n");
  console.log(`wrote ${count} sprites to public/sprites`);
}
main();
