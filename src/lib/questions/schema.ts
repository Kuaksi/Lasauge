import { z } from "zod";

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const answerSchema = z.object({
  canonical: z.string().min(1),
  aliases: z.array(z.string().min(1)),
  seedPopularity: z.number().min(0).max(1),
});

export const questionSchema = z.object({
  id: z.string().regex(/^[a-z]+-\d{4}$/),
  category: z.string().min(1),
  difficulty: z.enum(DIFFICULTIES),
  prompt: z.string().min(8),
  notes: z.string().optional(),
  answers: z.array(answerSchema),
});

export type QuestionAnswer = z.infer<typeof answerSchema>;
export type QuestionData = z.infer<typeof questionSchema>;
