/** Shared between the server and the browser. */
export const PROVIDER_IDS = ["claude", "chatgpt", "gemini", "grok", "mistral", "deepseek", "llama"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];
export type SpeakerId = ProviderId | "final";

export const PROVIDER_INFO: Record<ProviderId, { name: string; color: string }> = {
  claude: { name: "Claude", color: "var(--claude)" },
  chatgpt: { name: "ChatGPT", color: "var(--chatgpt)" },
  gemini: { name: "Gemini", color: "var(--gemini)" },
  grok: { name: "Grok", color: "var(--grok)" },
  mistral: { name: "Mistral", color: "var(--mistral)" },
  deepseek: { name: "DeepSeek", color: "var(--deepseek)" },
  llama: { name: "Llama", color: "var(--llama)" },
};

export type Source = { n: number; title: string; url: string };

/** One JSON object per line on the /api/ask stream. */
export type AskEvent =
  | { type: "status"; text: string }
  | { type: "sources"; sources: Source[]; notes: string }
  | { type: "round"; round: number; label: string }
  | { type: "start"; round: number; speaker: SpeakerId; name: string }
  | { type: "delta"; round: number; speaker: SpeakerId; text: string }
  | { type: "end"; round: number; speaker: SpeakerId }
  | { type: "fail"; round: number; speaker: SpeakerId; message: string }
  | { type: "done" }
  | { type: "abort"; message: string };

export type PastTurn = { question: string; answer: string };

/** The final writer puts its notes about the panel after this line. */
export const NOTES_MARKER = "<<<PANEL NOTES>>>";

export const MAX_QUESTION = 8000;
export const MAX_REBUTTALS = 3;
export const MAX_HISTORY = 6;

export type Settings = {
  name: string;
  personality: string;
  rules: string;
  enabled: ProviderId[];
  writer: ProviderId;
  models: Partial<Record<ProviderId, string>>;
  rebuttals: number;
  webSearch: boolean;
};

export type ProviderStatus = {
  id: ProviderId;
  name: string;
  keyVar: string;
  hasKey: boolean;
  defaultModel: string;
  model: string;
  enabled: boolean;
};
