import "server-only";
import { anthropic } from "@ai-sdk/anthropic";
import { google } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import { mockModel } from "./mock";
import type { DebaterId } from "./protocol";

type Debater = {
  id: DebaterId;
  name: string;
  keyVar: string;
  modelId: string;
  build: (modelId: string) => LanguageModel;
};

const DEBATERS: Debater[] = [
  {
    id: "claude",
    name: "Claude",
    keyVar: "ANTHROPIC_API_KEY",
    modelId: process.env.CLAUDE_MODEL || "claude-opus-5-5",
    build: (m) => anthropic(m),
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    keyVar: "OPENAI_API_KEY",
    modelId: process.env.OPENAI_MODEL || "gpt-6-astra",
    build: (m) => openai(m),
  },
  {
    id: "gemini",
    name: "Gemini",
    keyVar: "GOOGLE_GENERATIVE_AI_API_KEY",
    modelId: process.env.GEMINI_MODEL || "gemini-4-argon",
    build: (m) => google(m),
  },
];

/** Fake answers for local development; never used in production. */
export const mockMode = process.env.TRIO_MOCK === "1" && process.env.NODE_ENV !== "production";

export type ActiveDebater = { id: DebaterId; name: string; modelId: string; model: LanguageModel };

export function debaterStatus() {
  return DEBATERS.map((d) => ({
    id: d.id,
    name: d.name,
    modelId: mockMode ? "mock" : d.modelId,
    ready: mockMode || Boolean(process.env[d.keyVar]),
    keyVar: d.keyVar,
  }));
}

export function activeDebaters(): ActiveDebater[] {
  return DEBATERS.filter((d) => mockMode || process.env[d.keyVar]).map((d) => ({
    id: d.id,
    name: d.name,
    modelId: d.modelId,
    model: mockMode ? mockModel(d.name) : d.build(d.modelId),
  }));
}
