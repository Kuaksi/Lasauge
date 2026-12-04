import { z } from "zod";

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Fixed rarity tier of an answer, set by the author (C U R E L M). */
export const ANSWER_TIERS = ["common", "uncommon", "rare", "epic", "legendary", "mythic"] as const;
export const TIER_LETTERS: Record<string, (typeof ANSWER_TIERS)[number]> = {
  C: "common",
  U: "uncommon",
  R: "rare",
  E: "epic",
  L: "legendary",
  M: "mythic",
};

export const answerSchema = z.object({
  canonical: z.string().min(1),
  aliases: z.array(z.string().min(1)),
  seedPopularity: z.number().min(0).max(1),
  tier: z.enum(ANSWER_TIERS).optional(),
});

export const questionSchema = z.object({
  id: z.string().regex(/^[a-z]+-\d{4}$/),
  category: z.string().min(1),
  difficulty: z.enum(DIFFICULTIES),
  /** school grade (1–10) the question is written for */
  grade: z.number().int().min(1).max(10).optional(),
  prompt: z.string().min(8),
  notes: z.string().optional(),
  answers: z.array(answerSchema),
});

export type QuestionAnswer = z.infer<typeof answerSchema>;
export type QuestionData = z.infer<typeof questionSchema>;
