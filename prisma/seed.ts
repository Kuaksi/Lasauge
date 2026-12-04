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
  const seededIds: string[] = [];
  for (const cat of CATEGORIES) {
    const file = path.join(dir, `${cat.slug}.json`);
    if (!fs.existsSync(file)) continue;
    const questions = JSON.parse(fs.readFileSync(file, "utf8")) as QuestionData[];
    for (const q of questions) {
      await db.$transaction(async (tx) => {
        await tx.question.upsert({
          where: { id: q.id },
          create: { id: q.id, category: q.category, difficulty: q.difficulty, grade: q.grade ?? null, prompt: q.prompt, notes: q.notes ?? null, shuffleKey: shuffleKeyFor(q.id) },
          update: { category: q.category, difficulty: q.difficulty, grade: q.grade ?? null, prompt: q.prompt, notes: q.notes ?? null, shuffleKey: shuffleKeyFor(q.id) },
        });
        await tx.question.update({ where: { id: q.id }, data: { active: true } });
        const existing = await tx.answer.findMany({ where: { questionId: q.id }, select: { id: true, canonical: true, aliases: true, tier: true } });
        const byCanonical = new Map(existing.map((a) => [a.canonical, a]));
        const missing = q.answers.filter((a) => !byCanonical.has(a.canonical));
        if (missing.length)
          await tx.answer.createMany({ data: missing.map((a) => ({ questionId: q.id, canonical: a.canonical, aliases: a.aliases, seedPopularity: a.seedPopularity, tier: a.tier ?? null })) });
        for (const a of q.answers) {
          const cur = byCanonical.get(a.canonical);
          // only touch rows that actually changed (keeps re-seeding on every deploy fast)
          if (cur && (resetPriors || cur.aliases.join("|") !== a.aliases.join("|") || (cur.tier ?? null) !== (a.tier ?? null)))
            await tx.answer.update({ where: { id: cur.id }, data: { aliases: a.aliases, tier: a.tier ?? null, ...(resetPriors ? { seedPopularity: a.seedPopularity } : {}) } });
        }
        aCount += q.answers.length;
      });
      qCount++;
      seededIds.push(q.id);
    }
    console.log(`${cat.slug}: ${questions.length}`);
  }
  // Questions no longer in the data files (e.g. the archived gaming pool) stop being served.
  if (seededIds.length) {
    const off = await db.question.updateMany({ where: { id: { notIn: seededIds }, active: true }, data: { active: false } });
    if (off.count) console.log(`deactivated ${off.count} old questions`);
  }
  console.log(`seeded ${qCount} questions, ${aCount} answers`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
