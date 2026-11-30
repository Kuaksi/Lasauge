/** The 10 trivia categories. `slug` names the data file; `prefix` starts each question id. */
export const CATEGORIES = [
  { slug: "geography", prefix: "geo", name: "Geography" },
  { slug: "history", prefix: "hist", name: "History" },
  { slug: "science", prefix: "sci", name: "Science & space" },
  { slug: "nature", prefix: "nat", name: "Animals & nature" },
  { slug: "food", prefix: "food", name: "Food & drink" },
  { slug: "sports", prefix: "sport", name: "Sports" },
  { slug: "movies-tv", prefix: "film", name: "Movies & TV" },
  { slug: "music", prefix: "music", name: "Music" },
  { slug: "gaming", prefix: "game", name: "Video games" },
  { slug: "everyday", prefix: "life", name: "Everyday life & brands" },
] as const;

export type CategorySlug = (typeof CATEGORIES)[number]["slug"];
export const CATEGORY_SLUGS = CATEGORIES.map((c) => c.slug) as CategorySlug[];
/** minimum questions per category (more are welcome) */
export const QUESTIONS_PER_CATEGORY = 40;
export const TOTAL_QUESTIONS = CATEGORIES.length * QUESTIONS_PER_CATEGORY;
