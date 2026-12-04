import { CATEGORIES, QUESTIONS_PER_CATEGORY, TOTAL_QUESTIONS } from "./categories";
import { questionSchema, type QuestionData } from "./schema";
import { damerauLevenshtein, matchKey, normalize } from "../trivia/normalize";

/** School questions can be small complete sets (the 5 oceans, the 7 continents); most have many more. */
export const MIN_ANSWERS = 5;
/** below this many answers a question gets a warning (fine only for small complete sets) */
export const GOOD_ANSWERS = 15;
/** Allowed number of answers per tier in each question. */
export const TIER_COUNTS = {
  common: [1, 15],
  uncommon: [1, 25],
  rare: [1, 80],
  epic: [0, 600],
  legendary: [0, 3],
  mythic: [0, 2],
} as const;
export const MAX_PROMPT_LENGTH = 100;

export interface ValidationIssue {
  level: "error" | "warning";
  questionId?: string;
  message: string;
}

const PROMPT_STOPWORDS = new Set(["name", "a", "an", "the", "any", "in", "of", "from", "that", "is", "was", "one"]);

function promptTokens(prompt: string): Set<string> {
  return new Set(normalize(prompt).split(" ").filter((t) => t && !PROMPT_STOPWORDS.has(t)));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  const union = a.size + b.size - inter;
  return union === 0 ? 1 : inter / union;
}

export function validatePool(
  questions: QuestionData[],
  opts: { requireFullCounts?: boolean } = {},
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const err = (message: string, questionId?: string) => issues.push({ level: "error", message, questionId });
  const warn = (message: string, questionId?: string) => issues.push({ level: "warning", message, questionId });

  const byId = new Map<string, QuestionData>();
  const categoryBySlug = new Map<string, (typeof CATEGORIES)[number]>(CATEGORIES.map((c) => [c.slug, c]));

  for (const q of questions) {
    const parsed = questionSchema.safeParse(q);
    if (!parsed.success) {
      err(`Schema error: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`, q.id);
      continue;
    }
    if (byId.has(q.id)) err(`Duplicate id ${q.id}`, q.id);
    byId.set(q.id, q);

    const cat = categoryBySlug.get(q.category);
    if (!cat) err(`Unknown category "${q.category}"`, q.id);
    else if (!q.id.startsWith(`${cat.prefix}-`)) err(`Id must start with "${cat.prefix}-"`, q.id);

    if (q.prompt.length > MAX_PROMPT_LENGTH) err(`Prompt is ${q.prompt.length} chars (max ${MAX_PROMPT_LENGTH})`, q.id);
    if (q.answers.length < MIN_ANSWERS) err(`Only ${q.answers.length} answers (min ${MIN_ANSWERS})`, q.id);
    else if (q.answers.length < GOOD_ANSWERS) warn(`Only ${q.answers.length} answers: fine for a small complete set`, q.id);
    if (!q.grade) err("Missing school grade (header must be ## id | g1…g10 | prompt)", q.id);

    const counts: Record<string, number> = {};
    for (const a of q.answers) {
      if (!a.tier) err(`Answer "${a.canonical}" has no tier letter`, q.id);
      else counts[a.tier] = (counts[a.tier] ?? 0) + 1;
    }
    for (const [tier, [min, max]] of Object.entries(TIER_COUNTS)) {
      const n = counts[tier] ?? 0;
      if (n < min || n > max) err(`${n} ${tier} answers (needs ${min}–${max})`, q.id);
    }
    if ((counts.legendary ?? 0) + (counts.mythic ?? 0) < 1) err("Needs at least one Legendary or Mythic answer", q.id);

    const sum = q.answers.reduce((s, a) => s + a.seedPopularity, 0);
    if (sum < 0.9 || sum > 1.1) err(`seedPopularity sums to ${sum.toFixed(3)} (must be 0.9–1.1)`, q.id);

    // Canonical/alias collisions inside a question.
    const keyOwner = new Map<string, number>();
    q.answers.forEach((a, idx) => {
      const seenInAnswer = new Set<string>();
      for (const text of [a.canonical, ...a.aliases]) {
        const key = matchKey(text);
        if (!key) {
          err(`Answer text "${text}" normalizes to empty`, q.id);
          continue;
        }
        if (seenInAnswer.has(key)) {
          err(`Duplicate alias "${text}" within answer "${a.canonical}"`, q.id);
          continue;
        }
        seenInAnswer.add(key);
        const owner = keyOwner.get(key);
        if (owner !== undefined && owner !== idx) {
          err(`"${text}" (answer "${a.canonical}") collides with answer "${q.answers[owner].canonical}"`, q.id);
        } else keyOwner.set(key, idx);
      }
    });
  }

  // Duplicate / near-duplicate prompts across the pool.
  const list = [...byId.values()].map((q) => ({
    id: q.id,
    norm: normalize(q.prompt),
    tokens: promptTokens(q.prompt),
  }));
  const seenNorm = new Map<string, string>();
  for (const item of list) {
    const other = seenNorm.get(item.norm);
    if (other) err(`Duplicate prompt (same as ${other})`, item.id);
    else seenNorm.set(item.norm, item.id);
  }
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      if (a.norm === b.norm) continue;
      const close =
        (Math.abs(a.norm.length - b.norm.length) <= 3 && damerauLevenshtein(a.norm, b.norm, 3) <= 3) ||
        (a.tokens.size >= 3 && b.tokens.size >= 3 && jaccard(a.tokens, b.tokens) >= 0.9);
      if (close) err(`Near-duplicate prompts: ${a.id} ≈ ${b.id}`, a.id);
    }
  }

  if (opts.requireFullCounts) {
    for (const cat of CATEGORIES) {
      const count = [...byId.values()].filter((q) => q.category === cat.slug).length;
      if (count < QUESTIONS_PER_CATEGORY) err(`Category ${cat.slug} has ${count} questions (needs at least ${QUESTIONS_PER_CATEGORY})`);
    }
    if (byId.size < TOTAL_QUESTIONS) err(`Pool has ${byId.size} questions (needs at least ${TOTAL_QUESTIONS})`);
  } else {
    if (byId.size < TOTAL_QUESTIONS) warn(`Pool has ${byId.size}/${TOTAL_QUESTIONS} questions (partial mode)`);
  }
  return issues;
}
