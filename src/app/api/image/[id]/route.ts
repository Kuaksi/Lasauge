import { loadImage } from "@/lib/settings";

export async function GET(_req: Request, ctx: RouteContext<"/api/image/[id]">) {
  const { id } = await ctx.params;
  const img = await loadImage(id).catch(() => null);
  if (!img) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: { "Content-Type": img.mime, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" },
  });
}
