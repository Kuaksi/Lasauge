/** Compile data/questions-src/*.txt into data/questions/*.json. */
import fs from "node:fs";
import path from "node:path";
import { CATEGORIES } from "../src/lib/questions/categories";
import { parseQuestionSource } from "../src/lib/questions/source-format";
import { JSON_DIR, SRC_DIR } from "./lib-questions";

const only = process.argv.find((a) => a.startsWith("--category="))?.split("=")[1];
let failed = false;
fs.mkdirSync(JSON_DIR, { recursive: true });
for (const cat of CATEGORIES) {
  if (only && cat.slug !== only) continue;
  const src = path.join(SRC_DIR, `${cat.slug}.txt`);
  if (!fs.existsSync(src)) continue;
  const { questions, errors } = parseQuestionSource(fs.readFileSync(src, "utf8"), cat.slug);
  for (const e of errors) {
    failed = true;
    console.error(`${cat.slug}.txt:${e.line}: ${e.message}`);
  }
  fs.writeFileSync(path.join(JSON_DIR, `${cat.slug}.json`), JSON.stringify(questions, null, 2) + "\n");
  console.log(`${cat.slug}: ${questions.length} questions`);
}
process.exit(failed ? 1 : 0);
