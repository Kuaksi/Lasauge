/** Quick render of just the town map: pnpm tsx scripts/sprites/town/render-town.ts [out.png] */
import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";
import { buildTownSprites } from "./build-town";

const buf = buildTownSprites()["town/map.png"];
const png = new PNG({ width: buf.width, height: buf.height });
png.data = Buffer.from(buf.data);
const out = process.argv[2] ?? path.resolve(__dirname, "../../../public/sprites/town/map.png");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, PNG.sync.write(png));
console.log("wrote", out);
