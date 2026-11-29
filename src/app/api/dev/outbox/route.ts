import { NextResponse } from "next/server";
import { devOutbox } from "@/lib/server/mailer";

/** Dev/test only: read emails captured by the console mailer (used by Playwright). */
export async function GET(req: Request) {
  if (process.env.NODE_ENV === "production" || (process.env.MAIL_TRANSPORT ?? "console") !== "console") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const to = new URL(req.url).searchParams.get("to")?.toLowerCase();
  const mails = devOutbox().filter((m) => !to || m.to.toLowerCase() === to);
  return NextResponse.json({ mails });
}
