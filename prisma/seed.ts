/**
 * Load data/questions/*.json into Postgres. Safe to re-run:
 * - questions are upserted by id (prompt/notes/category/difficulty updated)
 * - answers are upserted by (questionId, canonical); aliases updated
 * - learned seedPopularity is kept unless --reset-priors is passed
 * - submission history is never touched; ids are never reused
 *   --if-empty      skip when questions already exist (used by e2e startup)
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { CATEGORIES } from "../src/lib/questions/categories";
import type { QuestionData } from "../src/lib/questions/schema";
import { shuffleKeyFor } from "../src/lib/trivia/shuffle";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const resetPriors = process.argv.includes("--reset-priors");
const ifEmpty = process.argv.includes("--if-empty");

async function main() {
  if (ifEmpty && (await db.question.count()) > 0) {
    console.log("questions already seeded, skipping");
    return;
  }
  const dir = path.resolve(__dirname, "../data/questions");
  let qCount = 0;
  let aCount = 0;
  for (const cat of CATEGORIES) {
    const file = path.join(dir, `${cat.slug}.json`);
    if (!fs.existsSync(file)) continue;
    const questions = JSON.parse(fs.readFileSync(file, "utf8")) as QuestionData[];
    for (const q of questions) {
      await db.$transaction(async (tx) => {
        await tx.question.upsert({
          where: { id: q.id },
          create: { id: q.id, category: q.category, difficulty: q.difficulty, prompt: q.prompt, notes: q.notes ?? null, shuffleKey: shuffleKeyFor(q.id) },
          update: { category: q.category, difficulty: q.difficulty, prompt: q.prompt, notes: q.notes ?? null, shuffleKey: shuffleKeyFor(q.id) },
        });
        for (const a of q.answers) {
          await tx.answer.upsert({
            where: { questionId_canonical: { questionId: q.id, canonical: a.canonical } },
            create: { questionId: q.id, canonical: a.canonical, aliases: a.aliases, seedPopularity: a.seedPopularity },
            update: { aliases: a.aliases, ...(resetPriors ? { seedPopularity: a.seedPopularity } : {}) },
          });
          aCount++;
        }
      });
      qCount++;
    }
    console.log(`${cat.slug}: ${questions.length}`);
  }
  console.log(`seeded ${qCount} questions, ${aCount} answers`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
