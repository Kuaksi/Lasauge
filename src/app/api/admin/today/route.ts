import { handler, json, requireAdmin } from "@/lib/server/api";
import { adminToday } from "@/lib/server/social";

export const GET = handler(async (req) => {
  await requireAdmin(req);
  return json(await adminToday());
});
