import { z } from "zod";
import { handler, json, parseBody, requireAdmin } from "@/lib/server/api";
import { adminAddAnswer, adminUpdateAnswer } from "@/lib/server/social";

const body = z.union([
  z.object({ action: z.literal("update"), answerId: z.string().min(1).max(64), canonical: z.string().min(1).max(120).optional(), aliases: z.array(z.string().min(1).max(120)).max(30).optional() }),
  z.object({ action: z.literal("add"), questionId: z.string().min(1).max(40), canonical: z.string().min(1).max(120), aliases: z.array(z.string().min(1).max(120)).max(30).default([]) }),
]);

export const POST = handler(async (req) => {
  await requireAdmin(req);
  const b = await parseBody(req, body);
  if (b.action === "update") return json(await adminUpdateAnswer(b.answerId, { canonical: b.canonical, aliases: b.aliases }));
  return json(await adminAddAnswer(b.questionId, b.canonical, b.aliases));
});
