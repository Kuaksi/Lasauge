import { CATEGORIES } from "../src/lib/questions/categories";
import { loadJsonPool } from "./lib-questions";

const pool = loadJsonPool();
console.log(`Total questions: ${pool.length}\n`);
console.log("Category".padEnd(22) + "Total  Easy  Med  Hard  AvgAns");
for (const cat of CATEGORIES) {
  const qs = pool.filter((q) => q.category === cat.slug);
  const d = (x: string) => qs.filter((q) => q.difficulty === x).length;
  const avg = qs.length ? qs.reduce((s, q) => s + q.answers.length, 0) / qs.length : 0;
  console.log(
    cat.slug.padEnd(22) +
      String(qs.length).padStart(5) + String(d("easy")).padStart(6) + String(d("medium")).padStart(5) +
      String(d("hard")).padStart(6) + avg.toFixed(1).padStart(8),
  );
}
const avgAll = pool.length ? pool.reduce((s, q) => s + q.answers.length, 0) / pool.length : 0;
console.log(`\nAverage answers per question: ${avgAll.toFixed(1)}`);
console.log(`Total answers: ${pool.reduce((s, q) => s + q.answers.length, 0)}`);
console.log("\n20 questions with the fewest answers:");
for (const q of [...pool].sort((a, b) => a.answers.length - b.answers.length).slice(0, 20)) {
  console.log(`  ${q.id.padEnd(12)} ${String(q.answers.length).padStart(3)}  ${q.prompt}`);
}
