import { NextResponse } from "next/server";
import { rollover } from "@/lib/server/social";

/**
 * Nightly rollover (Vercel Cron at 04:00 and 05:00 UTC so one of them lands on 00:00 Eastern in both EDT
 * and EST). Finalizes yesterday and pre-warms today's set. Idempotent.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await rollover());
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
