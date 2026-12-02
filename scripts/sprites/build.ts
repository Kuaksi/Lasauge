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
import { buildLogoSprites } from "./logo";
import { buildLeonScene } from "./scene-art";
import { buildTownSprites } from "./town/build-town";
import { buildCaponeraSprites } from "./town/caponera";

const OUT = path.resolve(__dirname, "../../public/sprites");

function write(rel: string, buf: PixBuf) {
  const png = new PNG({ width: buf.width, height: buf.height });
  png.data = Buffer.from(buf.data);
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, PNG.sync.write(png));
}

// icons before hero: icons cut from the hand-drawn hero art replace the procedural ones
const groups: Record<string, () => Record<string, PixBuf>> = { ui: buildUiSprites, icons: buildIconSprites, hero: () => ({ ...buildHeroSprites(), ...buildHandHeroSprites() }), scenes: buildSceneSprites, monsters: buildMonsterSprites, logo: buildLogoSprites, leon: buildLeonScene, town: () => ({ ...buildTownSprites(), ...buildCaponeraSprites() }) };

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
