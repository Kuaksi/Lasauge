/**
 * The 8 school subjects of the daily quest. Questions are school level, 1st to 10th grade: open
 * "Name a…" prompts with many right answers. `slug` names the data file; `prefix` starts each question id.
 * (The old general-trivia pool lives in data/questions-archive/general and is no longer served.)
 */
export const CATEGORIES = [
  { slug: "math", prefix: "math", name: "Math", icon: "➗" },
  { slug: "language", prefix: "lang", name: "Reading & Writing", icon: "📖" },
  { slug: "science", prefix: "lab", name: "Science", icon: "🔬" },
  { slug: "animals-plants", prefix: "zoo", name: "Animals & Plants", icon: "🌱" },
  { slug: "geography", prefix: "map", name: "Geography", icon: "🌍" },
  { slug: "history", prefix: "past", name: "History & Social Studies", icon: "🏛" },
  { slug: "arts", prefix: "arts", name: "Art & Music", icon: "🎨" },
  { slug: "health", prefix: "gym", name: "Health & PE", icon: "⚽" },
] as const;

export type CategorySlug = (typeof CATEGORIES)[number]["slug"];
export const CATEGORY_SLUGS = CATEGORIES.map((c) => c.slug) as CategorySlug[];
export const CATEGORY_BY_SLUG: Record<string, (typeof CATEGORIES)[number]> = Object.fromEntries(CATEGORIES.map((c) => [c.slug, c]));
/** questions per subject: 4 for each grade from 1 to 10 */
export const QUESTIONS_PER_CATEGORY = 40;
export const TOTAL_QUESTIONS = CATEGORIES.length * QUESTIONS_PER_CATEGORY;
/** School grades the questions are written for. */
export const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
/** easy = grades 1–3, medium = 4–7, hard = 8–10 */
export function difficultyForGrade(grade: number): "easy" | "medium" | "hard" {
  return grade <= 3 ? "easy" : grade <= 7 ? "medium" : "hard";
}
