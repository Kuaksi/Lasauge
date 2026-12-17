import { canDraw, redrawCharacter } from "@/lib/art";
import { ART_KEYS, artUrl, type ArtKey } from "@/lib/protocol";
import { loadArt, loadSettings, resetArt } from "@/lib/settings";

export const maxDuration = 120;

const isKey = (k: string): k is ArtKey => (ART_KEYS as readonly string[]).includes(k);

export async function GET(_req: Request, ctx: RouteContext<"/api/art/[key]">) {
  const { key } = await ctx.params;
  if (!isKey(key)) return new Response("Not found", { status: 404 });
  const art = await loadArt(key).catch(() => null);
  if (!art) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(art.data), {
    headers: { "Content-Type": art.mime, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" },
  });
}

/** Redraw one character with Gemini (from the Settings page). */
export async function POST(request: Request, ctx: RouteContext<"/api/art/[key]">) {
  const { key } = await ctx.params;
  if (!isKey(key)) return Response.json({ error: "Unknown picture." }, { status: 404 });
  if (!canDraw()) return Response.json({ error: "Drawing needs GOOGLE_GENERATIVE_AI_API_KEY set in Vercel." }, { status: 400 });
  const body = (await request.json().catch(() => null)) as { description?: unknown } | null;
  const description = typeof body?.description === "string" ? body.description.slice(0, 1000) : "";
  try {
    const v = await redrawCharacter(await loadSettings(), key, description, request.signal);
    return Response.json({ ok: true, version: v, url: artUrl(key, v) });
  } catch (err) {
    console.error("redraw failed", err);
    return Response.json({ error: err instanceof Error ? err.message.slice(0, 300) : "Gemini couldn't draw it." }, { status: 500 });
  }
}

/** Back to the built-in pixel art. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/art/[key]">) {
  const { key } = await ctx.params;
  if (!isKey(key)) return Response.json({ error: "Unknown picture." }, { status: 404 });
  await resetArt([key]);
  return Response.json({ ok: true });
}
