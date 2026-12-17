import { sanitize, saveSettings } from "@/lib/settings";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body) return Response.json({ error: "Nothing to save." }, { status: 400 });
  const settings = sanitize(body);
  try {
    await saveSettings(settings);
  } catch (err) {
    console.error("could not save settings", err);
    return Response.json({ error: err instanceof Error ? err.message : "Couldn't save." }, { status: 500 });
  }
  return Response.json({ ok: true, settings });
}
