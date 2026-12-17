import "server-only";
import { anthropic } from "@ai-sdk/anthropic";
import { deepseek } from "@ai-sdk/deepseek";
import { google } from "@ai-sdk/google";
import { groq } from "@ai-sdk/groq";
import { mistral } from "@ai-sdk/mistral";
import { openai } from "@ai-sdk/openai";
import { xai } from "@ai-sdk/xai";
import type { LanguageModel } from "ai";
import { cliModel, usesLogin } from "./cli";
import { mockModel } from "./mock";
import { PROVIDER_IDS, PROVIDER_INFO, type ProviderId, type ProviderStatus, type Settings } from "./protocol";

type Provider = { keyVar: string; envModel: string; defaultModel: string; build: (m: string) => LanguageModel };

const PROVIDERS: Record<ProviderId, Provider> = {
  claude: { keyVar: "ANTHROPIC_API_KEY", envModel: "CLAUDE_MODEL", defaultModel: "claude-opus-5-5", build: (m) => anthropic(m) },
  chatgpt: { keyVar: "OPENAI_API_KEY", envModel: "OPENAI_MODEL", defaultModel: "gpt-6-astra", build: (m) => openai(m) },
  gemini: { keyVar: "GOOGLE_GENERATIVE_AI_API_KEY", envModel: "GEMINI_MODEL", defaultModel: "gemini-4-argon", build: (m) => google(m) },
  grok: { keyVar: "XAI_API_KEY", envModel: "GROK_MODEL", defaultModel: "grok-4.7", build: (m) => xai(m) },
  mistral: { keyVar: "MISTRAL_API_KEY", envModel: "MISTRAL_MODEL", defaultModel: "mistral-large-latest", build: (m) => mistral(m) },
  deepseek: { keyVar: "DEEPSEEK_API_KEY", envModel: "DEEPSEEK_MODEL", defaultModel: "deepseek-v4-pro", build: (m) => deepseek(m) },
  llama: { keyVar: "GROQ_API_KEY", envModel: "LLAMA_MODEL", defaultModel: "meta-llama/llama-4-scout-17b-16e-instruct", build: (m) => groq(m) },
};

/** Fake answers for local development; never used in production. */
export const mockMode = process.env.TRIO_MOCK === "1" && process.env.NODE_ENV !== "production";

/** True when this model can be used: an API key is set, or (Claude, Gemini) you're signed in through the terminal app. */
export function hasKey(id: ProviderId): boolean {
  return mockMode || usesLogin(id) || Boolean(process.env[PROVIDERS[id].keyVar]);
}

/** True when the model has a real API key (needed for API-only features like Gemini pictures). */
export const hasApiKey = (id: ProviderId) => Boolean(process.env[PROVIDERS[id].keyVar]);

/** Through a login, an empty model id means "the terminal app's own default". */
const defaultModelFor = (id: ProviderId) => process.env[PROVIDERS[id].envModel] || (usesLogin(id) ? "" : PROVIDERS[id].defaultModel);

export function modelIdFor(id: ProviderId, s: Settings): string {
  return s.models[id]?.trim() || defaultModelFor(id);
}

export function providerStatus(s: Settings): ProviderStatus[] {
  return PROVIDER_IDS.map((id) => ({
    id,
    name: PROVIDER_INFO[id].name,
    keyVar: PROVIDERS[id].keyVar,
    hasKey: hasKey(id),
    login: !mockMode && usesLogin(id),
    defaultModel: defaultModelFor(id) || "app default",
    model: mockMode ? "mock" : modelIdFor(id, s) || "app default",
    enabled: s.enabled.includes(id),
  }));
}

export type Member = { id: ProviderId; name: string; model: LanguageModel };

export function member(id: ProviderId, s: Settings): Member {
  return {
    id,
    name: PROVIDER_INFO[id].name,
    model: mockMode
      ? mockModel(PROVIDER_INFO[id].name)
      : usesLogin(id)
        ? cliModel(id, modelIdFor(id, s))
        : PROVIDERS[id].build(modelIdFor(id, s)),
  };
}

/** The models taking part: switched on in Settings and with an API key or a login. */
export function panelFor(s: Settings): Member[] {
  return PROVIDER_IDS.filter((id) => s.enabled.includes(id) && hasKey(id)).map((id) => member(id, s));
}
