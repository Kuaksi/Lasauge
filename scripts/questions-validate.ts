/**
 * Validate the question pool. Strict by default (exact QUESTIONS_PER_CATEGORY per category).
 *   --partial            skip the count checks (used while the pool is being written)
 *   --category=<slug>    only report issues for that category (pool-wide dupes still checked)
 */
import { validatePool } from "../src/lib/questions/validate";
import { loadJsonPool } from "./lib-questions";

const partial = process.argv.includes("--partial") || process.env.QUESTIONS_PARTIAL === "1";
const only = process.argv.find((a) => a.startsWith("--category="))?.split("=")[1];
const pool = loadJsonPool();
const issues = validatePool(pool, { requireFullCounts: !partial });
const idsInCat = only ? new Set(pool.filter((q) => q.category === only).map((q) => q.id)) : null;
const shown = issues.filter((i) => !idsInCat || (i.questionId && idsInCat.has(i.questionId)));
for (const i of shown) console[i.level === "error" ? "error" : "warn"](`[${i.level}] ${i.questionId ?? "pool"}: ${i.message}`);
const errors = shown.filter((i) => i.level === "error").length;
console.log(`${pool.length} questions checked, ${errors} errors, ${shown.length - errors} warnings`);
process.exit(errors > 0 ? 1 : 0);
