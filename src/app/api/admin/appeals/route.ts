import { z } from "zod";
import { handler, json, parseBody, requireAdmin } from "@/lib/server/api";
import { approveAppeal, pendingAppeals, rejectAppeal } from "@/lib/server/social";

export const GET = handler(async (req) => {
  await requireAdmin(req);
  return json(await pendingAppeals());
});

const body = z.object({
  action: z.enum(["approve", "reject"]),
  dayKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  questionId: z.string().min(1).max(40),
  normalizedText: z.string().min(1).max(200),
  canonical: z.string().min(1).max(120).optional(),
  aliasOf: z.string().max(64).nullable().optional(),
});

export const POST = handler(async (req) => {
  await requireAdmin(req);
  const b = await parseBody(req, body);
  if (b.action === "reject") {
    await rejectAppeal(b.dayKey, b.questionId, b.normalizedText);
    return json({ ok: true });
  }
  return json(await approveAppeal(b.dayKey, b.questionId, b.normalizedText, { canonical: b.canonical ?? b.normalizedText, aliasOf: b.aliasOf }));
});
