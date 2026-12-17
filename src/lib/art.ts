import "server-only";
import { google } from "@ai-sdk/google";
import { generateImage } from "ai";
import { hasApiKey, mockMode } from "./providers";
import { PROVIDER_INFO, type ArtKey, type ProviderId, type Settings } from "./protocol";
import { loadArt, saveArt, saveImage } from "./settings";

/** Pictures need a real Gemini API key: the Gemini terminal app can't draw. */
export const canDraw = () => mockMode || hasApiKey("gemini");

const STYLE =
  "Original pixel-art game character in a cozy early-2000s isometric virtual-hotel style: chunky visible pixels, " +
  "clean dark 1-pixel outline, cute chibi proportions (big head, small body), bright friendly colours, " +
  "plain solid dark-navy (#213447) background, centered, no text, no logos, no watermark.";

function artPrompt(key: ArtKey, name: string, description: string): string {
  const extra = description.trim() ? ` Details: ${description.trim()}.` : "";
  if (key === "lasauge") return `${STYLE} Full-body standing portrait of ${name}, a friendly AI assistant character, facing the viewer.${extra}`;
  if (key === "lasauge-working")
    return `${STYLE} ${name}, a friendly AI assistant character, sitting at a small wooden desk typing on a laptop, ` +
      `isometric view with a diamond floor tile, a coffee mug and a potted plant on the desk.${extra}`;
  const who = PROVIDER_INFO[key as ProviderId].name;
  return `${STYLE} Full-body standing portrait of a character named ${who}, a member of an AI team, facing the viewer.${extra}`;
}

/** A small stand-in picture for mock mode: an SVG square with the prompt's first words. */
function mockPicture(label: string): { mime: string; data: Uint8Array } {
  const safe = label.replace(/[<&>"]/g, "").slice(0, 28);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" shape-rendering="crispEdges"><rect width="64" height="64" fill="#213447"/><rect x="20" y="10" width="24" height="16" fill="#7a3fd1"/><rect x="20" y="22" width="24" height="16" fill="#f1c7a5"/><rect x="26" y="28" width="4" height="4" fill="#111"/><rect x="34" y="28" width="4" height="4" fill="#111"/><rect x="18" y="40" width="28" height="16" fill="#f4b52b"/><text x="32" y="62" font-size="4" fill="#fff" text-anchor="middle" font-family="monospace">${safe}</text></svg>`;
  return { mime: "image/svg+xml", data: new TextEncoder().encode(svg) };
}

async function draw(s: Settings, prompt: string, reference: Uint8Array | null, aspectRatio: `${number}:${number}`, signal?: AbortSignal) {
  if (mockMode) return mockPicture(prompt.split(". ").at(-1) ?? "mock");
  const { image } = await generateImage({
    model: google.image(s.imageModel),
    prompt: reference ? { text: `Redraw this character with these changes, keeping the same art style. ${prompt}`, images: [reference] } : prompt,
    aspectRatio,
    abortSignal: signal,
  });
  return { mime: image.mediaType || "image/png", data: image.uint8Array };
}

/** Redraws one character with Gemini, using its current picture as a reference when there is one. */
export async function redrawCharacter(s: Settings, key: ArtKey, description: string, signal?: AbortSignal): Promise<number> {
  const current = s.art[key] ? await loadArt(key) : null;
  const ref = current && current.mime !== "image/svg+xml" ? new Uint8Array(current.data) : null;
  const pic = await draw(s, artPrompt(key, s.name, description), ref, key === "lasauge-working" ? "4:3" : "1:1", signal);
  return saveArt(key, pic.mime, pic.data);
}

/** Draws a picture for the chat. Returns its URL. */
export async function drawPicture(s: Settings, prompt: string, rules: string, signal?: AbortSignal): Promise<string> {
  const full = rules.trim() ? `${prompt}\n\nFollow these rules from the owner: ${rules.trim()}` : prompt;
  const pic = await draw(s, full, null, "1:1", signal);
  const id = crypto.randomUUID();
  await saveImage(id, pic.mime, pic.data, prompt);
  return `/api/image/${id}`;
}
