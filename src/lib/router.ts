import "server-only";
import { generateText, Output } from "ai";
import { z } from "zod";
import { mockMode, type Member } from "./providers";
import { ART_KEYS, MAX_REBUTTALS, PROVIDER_IDS, type PastTurn, type Settings } from "./protocol";

/** Decides whether a message is a normal question or a request for Lasauge to change itself. */

const schema = z.object({
  action: z
    .enum(["chat", "settings", "art", "draw", "code"])
    .describe(
      "chat: a normal question or conversation (the default). settings: change your name, personality, rules, team, debate rounds or web search. " +
        "art: redraw your own character or the team's characters. draw: make a picture for the user. " +
        "code: change how the app itself looks or works in a way settings can't.",
    ),
  settings: z
    .object({
      name: z.string().optional(),
      personality: z.string().optional().describe("The complete new personality text."),
      rules: z.string().optional().describe("The complete new rules text (keep existing rules unless asked to remove them)."),
      enabled: z.array(z.enum(PROVIDER_IDS)).optional().describe("The complete list of team members who should be on."),
      writer: z.enum(PROVIDER_IDS).optional(),
      rebuttals: z.number().int().min(0).max(MAX_REBUTTALS).optional(),
      webSearch: z.boolean().optional(),
    })
    .optional()
    .describe("Only the fields that should change."),
  art: z
    .object({
      who: z.array(z.enum(ART_KEYS)).describe("lasauge = your portrait, lasauge-working = you at your computer, or team members."),
      description: z.string().describe("What the new picture should look like or what to change."),
    })
    .optional(),
  draw: z.object({ prompt: z.string().describe("A detailed image prompt.") }).optional(),
  code: z.object({ request: z.string().describe("The change to make, in plain words, with every detail the owner gave.") }).optional(),
  reply: z.string().describe("A short reply in your voice saying what you're doing (one or two sentences). Empty for chat."),
});
export type Route = z.infer<typeof schema>;

function mockRoute(q: string): Route {
  const m = q.toLowerCase();
  if (/^(draw|paint|make a picture|generate an image)/.test(m)) return { action: "draw", draw: { prompt: q }, reply: "Here's what I drew!" };
  if (/(redraw|your look|your art|change how you look|the team's look)/.test(m)) return { action: "art", art: { who: ["lasauge", "lasauge-working"], description: q }, reply: "New look coming up!" };
  if (/(your code|change the app|add a button|add a feature)/.test(m)) return { action: "code", code: { request: q }, reply: "I'll write that change and open a pull request." };
  const p = m.match(/(?:be|personality to|sound) (.+)/);
  if (/^(change|set|make) your|^be /.test(m) && p) return { action: "settings", settings: { personality: p[1] }, reply: "Done, I updated my personality." };
  return { action: "chat", reply: "" };
}

export async function route(q: string, history: PastTurn[], s: Settings, judge: Member, signal: AbortSignal): Promise<Route> {
  if (mockMode) return mockRoute(q);
  const current = {
    name: s.name,
    personality: s.personality,
    rules: s.rules,
    enabled: s.enabled,
    writer: s.writer,
    rebuttals: s.rebuttals,
    webSearch: s.webSearch,
  };
  const recent = history.slice(-2).map((t) => `User: ${t.question}\nYou: ${t.answer.slice(0, 600)}`).join("\n\n");
  try {
    const { output } = await generateText({
      model: judge.model,
      abortSignal: signal,
      maxOutputTokens: 2000,
      output: Output.object({ schema }),
      instructions:
        `You are ${s.name}, an AI assistant app that the owner can change by asking in chat. Decide what the owner's message is. ` +
        `Pick "chat" for anything that is a question or conversation, including questions about yourself. Only pick another action ` +
        `when the owner clearly asks you to change yourself, redraw characters, draw a picture, or change the app's code. ` +
        `Settings can change: name, personality, rules, which team members are on (${PROVIDER_IDS.join(", ")}), who writes the final answer, ` +
        `debate rounds (0-${MAX_REBUTTALS}) and web search. Anything else about how the app looks or works is "code".\n\n` +
        `Current settings:\n${JSON.stringify(current, null, 2)}`,
      prompt: `${recent ? `Recent conversation:\n${recent}\n\n` : ""}Owner's message: ${q}`,
    });
    return output ?? { action: "chat", reply: "" };
  } catch (err) {
    if (signal.aborted) throw err;
    console.error("router failed, treating as chat", err);
    return { action: "chat", reply: "" };
  }
}
