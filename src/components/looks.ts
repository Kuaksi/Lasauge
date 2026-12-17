import type { ProviderId } from "@/lib/protocol";
import type { Look } from "./pixel";

/** One original pixel character per AI on the panel. Shirt colours match each model's colour. */
export const PANEL_LOOKS: Record<ProviderId, Look> = {
  claude: { hair: "#8a4b2a", skin: "#f3cfb0", shirt: "#d97757", pants: "#3a3550", style: "short" },
  chatgpt: { hair: "#1f2a2a", skin: "#c99b78", shirt: "#19a37f", pants: "#2c3442", style: "cap", accent: "#0f6f57" },
  gemini: { hair: "#e8c24a", skin: "#f6d6bd", shirt: "#4c7ee8", pants: "#283055", style: "long" },
  grok: { hair: "#d9d9e0", skin: "#a8775a", shirt: "#8b95a7", pants: "#1c1f27", style: "spiky" },
  mistral: { hair: "#d1492e", skin: "#f1c3a0", shirt: "#ff8a1f", pants: "#3b2f2a", style: "long" },
  deepseek: { hair: "#243b8f", skin: "#e8b995", shirt: "#3b5bdb", pants: "#22253a", style: "cap", accent: "#1d2f8a" },
  llama: { hair: "#5a3d2b", skin: "#8c5a3c", shirt: "#a35bd6", pants: "#2c2440", style: "short" },
};

export const PANEL_HEX: Record<ProviderId, string> = Object.fromEntries(
  Object.entries(PANEL_LOOKS).map(([k, v]) => [k, v.shirt]),
) as Record<ProviderId, string>;
