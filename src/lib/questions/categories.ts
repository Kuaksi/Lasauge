/** The 20 trivia categories. `slug` names the data file; `prefix` starts each question id. */
export const CATEGORIES = [
  { slug: "rpgs", prefix: "rpg", name: "RPGs & JRPGs" },
  { slug: "shooters", prefix: "fps", name: "Shooters (FPS/TPS)" },
  { slug: "nintendo", prefix: "nin", name: "Nintendo franchises" },
  { slug: "playstation", prefix: "ps", name: "PlayStation exclusives & history" },
  { slug: "xbox-pc", prefix: "xpc", name: "Xbox & PC gaming" },
  { slug: "mobas-esports", prefix: "moba", name: "MOBAs & esports" },
  { slug: "battle-royale", prefix: "br", name: "Battle royale & live service games" },
  { slug: "fighting", prefix: "fgt", name: "Fighting games" },
  { slug: "retro-arcade", prefix: "retro", name: "Retro & arcade (pre-2000)" },
  { slug: "indie", prefix: "indie", name: "Indie games" },
  { slug: "horror", prefix: "hor", name: "Horror games" },
  { slug: "open-world", prefix: "ow", name: "Open-world & action-adventure" },
  { slug: "mmos", prefix: "mmo", name: "MMOs" },
  { slug: "strategy", prefix: "strat", name: "Strategy, RTS & 4X" },
  { slug: "sports-racing", prefix: "spr", name: "Sports & racing games" },
  { slug: "mobile", prefix: "mob", name: "Mobile games" },
  { slug: "studios", prefix: "studio", name: "Studios, developers & publishers" },
  { slug: "characters", prefix: "char", name: "Characters, villains & companions" },
  { slug: "culture", prefix: "cult", name: "Gaming culture, speedruns & memes" },
  { slug: "hardware", prefix: "hw", name: "Consoles, hardware & accessories" },
] as const;

export type CategorySlug = (typeof CATEGORIES)[number]["slug"];
export const CATEGORY_SLUGS = CATEGORIES.map((c) => c.slug) as CategorySlug[];
export const QUESTIONS_PER_CATEGORY = 100;
export const TOTAL_QUESTIONS = CATEGORIES.length * QUESTIONS_PER_CATEGORY;
