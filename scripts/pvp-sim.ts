/**
 * PvP class balance: every class vs every class with equal gear, both moving first half the time.
 *   pnpm pvp-sim [--level=20] [--n=400]
 * Each hero spends its talent points in a random spec (toward its abilities first) and takes the counter +
 * strongest abilities. Target: every matchup between 40% and 60%. Knobs: PVP in src/lib/arena/config.ts.
 */
import { CLASS_IDS, type ClassId } from "../src/lib/character/classes";
import { ABILITIES, SPECS } from "../src/lib/combat/abilities";
import { buildProfile } from "../src/lib/combat/profile";
import { autoDuel } from "../src/lib/combat/pvp";
import { TALENT_TREES, canSpend, learnedAbilities, pointsTotal, type TalentRanks } from "../src/lib/combat/talents";
import { SLOTS } from "../src/lib/game/config";
import { generateItem } from "../src/lib/gear/items";
import fs from "node:fs";
import path from "node:path";
import tuning from "../src/lib/arena/pvp-tuning.json";

let s = 1234;
const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const arg = (k: string, d: number) => Number(process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=")[1] ?? d);
const LEVEL = arg("level", 20);
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
const N = arg("n", 400);

export function simHero(cls: ClassId, level: number, spec: string) {
  const talents: TalentRanks = {};
  const typeRank = { capstone: 0, ability: 1, notable: 2, minor: 3 } as const;
  for (let i = 0; i < pointsTotal(level); i++) {
    const node = TALENT_TREES[cls].filter((n) => !canSpend(cls, level, talents, n.id)).sort((a, b) => Number(a.spec !== spec) - Number(b.spec !== spec) || a.r - b.r || typeRank[a.type] - typeRank[b.type])[0];
    if (!node) break;
    talents[node.id] = 1;
  }
  const learned = learnedAbilities(cls, talents).map((id) => ABILITIES[id]);
  const rank = { capstone: 0, b: 1, a: 2, base: 3 } as const;
  const counter = learned.find((a) => a.counter);
  const rest = learned.filter((a) => a !== counter).sort((a, b) => rank[a.tier] - rank[b.tier]);
  const loadout = [...(counter ? [counter] : []), ...rest].slice(0, 4).map((a) => a.id);
  const items = SLOTS.map((slot) => ({ ...generateItem({ cls, slot, tier: "rare", itemLevel: level, rand: () => 0.5 }), upgradeLevel: 0 }));
  return buildProfile(cls, cls, level, items, talents, { loadout });
}

if (process.argv[1]?.includes("pvp-sim")) {
  if (process.argv.includes("--fit")) fit();
  else main();
}

function main() {
const win: Record<string, number> = {};
for (let xi = 0; xi < CLASS_IDS.length; xi++)
  for (let yi = xi + 1; yi < CLASS_IDS.length; yi++) {
    const x = CLASS_IDS[xi], y = CLASS_IDS[yi];
    let wins = 0;
    for (let i = 0; i < N; i++) {
      const hx = simHero(x, LEVEL, pick(SPECS[x]).id);
      const hy = simHero(y, LEVEL, pick(SPECS[y]).id);
      const seed = Math.floor(rand() * 2 ** 31);
      // alternate who acts first
      if (i % 2 === 0) wins += autoDuel(seed, hx, hy).result === "win" ? 1 : 0;
      else wins += autoDuel(seed, hy, hx).result === "loss" ? 1 : 0;
    }
    win[`${x}:${y}`] = Math.round((wins / N) * 100);
    win[`${y}:${x}`] = 100 - win[`${x}:${y}`];
  }
let worst = 0;
console.log(`level ${LEVEL}, ${N} duels per matchup (row = class, % wins vs column)\n`);
console.log(`          ${CLASS_IDS.map((c) => c.padStart(8)).join("")}   avg`);
for (const x of CLASS_IDS) {
  const cells = CLASS_IDS.map((y) => (x === y ? 50 : win[`${x}:${y}`]));
  for (const c of cells) worst = Math.max(worst, Math.abs(c - 50));
  const avg = Math.round(cells.filter((_, i) => CLASS_IDS[i] !== x).reduce((a, b) => a + b, 0) / (CLASS_IDS.length - 1));
  console.log(`${x.padEnd(10)}${cells.map((c) => `${c}%`.padStart(8)).join("")}   ${avg}%`);
}
console.log(`\nworst matchup: ${50 + worst}/${50 - worst} — ${worst <= 10 ? "OK (all within 40–60%)" : "needs tuning"}`);
}

/** win % per class pair at a level */
function matrix(level: number, n: number) {
  const win: Record<string, number> = {};
  for (let xi = 0; xi < CLASS_IDS.length; xi++)
    for (let yi = xi + 1; yi < CLASS_IDS.length; yi++) {
      const x = CLASS_IDS[xi], y = CLASS_IDS[yi];
      let wins = 0;
      for (let i = 0; i < n; i++) {
        const hx = simHero(x, level, pick(SPECS[x]).id);
        const hy = simHero(y, level, pick(SPECS[y]).id);
        const seed = Math.floor(rand() * 2 ** 31);
        if (i % 2 === 0) wins += autoDuel(seed, hx, hy).result === "win" ? 1 : 0;
        else wins += autoDuel(seed, hy, hx).result === "loss" ? 1 : 0;
      }
      win[`${x}:${y}`] = (wins / n) * 100;
      win[`${y}:${x}`] = 100 - win[`${x}:${y}`];
    }
  return win;
}

/** Fit per-class damage multipliers at each tuning level so every class averages ~50%. */
function fit() {
  const t = tuning as { levels: number[]; dmg: Record<ClassId, number[]> };
  const ITER = arg("iter", 12);
  const only = process.argv.find((a) => a.startsWith("--only="))?.split("=")[1]?.split(",").map(Number);
  t.levels.forEach((level, li) => {
    if (only && !only.includes(level)) return;
    for (let it = 0; it < ITER; it++) {
      const win = matrix(level, arg("n", 120));
      const avg = (c: ClassId) => CLASS_IDS.filter((y) => y !== c).reduce((a, y) => a + win[`${c}:${y}`], 0) / (CLASS_IDS.length - 1);
      const step = 0.012 * (1 - it / (ITER + 2));
      for (const c of CLASS_IDS) t.dmg[c][li] = Math.round(t.dmg[c][li] * Math.exp(-step * (avg(c) - 50)) * 1000) / 1000;
      const worst = Math.max(...Object.values(win).map((w) => Math.abs(w - 50)));
      console.log(`level ${level} iter ${it}: ${CLASS_IDS.map((c) => `${c} ${Math.round(avg(c))}%`).join(" · ")} · worst ±${Math.round(worst)}`);
    }
  });
  fs.writeFileSync(path.join(__dirname, "../src/lib/arena/pvp-tuning.json"), JSON.stringify(t, null, 2) + "\n");
  console.log("wrote src/lib/arena/pvp-tuning.json");
}
