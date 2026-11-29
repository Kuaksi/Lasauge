import fs from "node:fs";
import path from "node:path";
import { CATEGORIES } from "../src/lib/questions/categories";
import type { QuestionData } from "../src/lib/questions/schema";

export const ROOT = path.resolve(__dirname, "..");
export const SRC_DIR = path.join(ROOT, "data/questions-src");
export const JSON_DIR = path.join(ROOT, "data/questions");

export function loadJsonPool(): QuestionData[] {
  const all: QuestionData[] = [];
  for (const cat of CATEGORIES) {
    const file = path.join(JSON_DIR, `${cat.slug}.json`);
    if (!fs.existsSync(file)) continue;
    const data = JSON.parse(fs.readFileSync(file, "utf8")) as QuestionData[];
    all.push(...data);
  }
  return all;
}
