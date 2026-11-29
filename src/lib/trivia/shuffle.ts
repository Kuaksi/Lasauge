import { createHmac } from "node:crypto";

/** Position of a question in the secret, fixed shuffle of the pool. */
export function shuffleKeyFor(questionId: string, secret = process.env.DAILY_SEED_SECRET ?? "dev-daily-seed"): string {
  return createHmac("sha256", secret).update(questionId).digest("hex");
}
