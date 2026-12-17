import "server-only";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";

/** A fake model that streams a canned reply, for building the UI without API keys. */
export function mockModel(name: string) {
  return new MockLanguageModelV4({
    doStream: async (options) => {
      const prompt = JSON.stringify(options.prompt);
      const verdict = prompt.includes("You are the moderator");
      const rebuttal = prompt.includes("Round ");
      const text = verdict
        ? `## Final answer\nAll three debaters agree on the core idea, with ${name} tying the points together.\n\n## Where they agreed\n- The main facts\n- The overall recommendation\n\n## Where they disagreed\n- How much detail matters\n\n## Who changed their mind\nChatGPT softened its first claim after Gemini's critique.`
        : rebuttal
          ? `**Critique**\nThe others make fair points, but one of them skipped an important caveat.\n\n**Revised answer**\n${name} keeps its position, adding the caveat the others raised.`
          : `${name} here. My opening answer: this is a **mock** reply so the app can be tried without API keys.\n\n- First point\n- Second point`;
      const words = text.split(/(?<= )/);
      return {
        stream: simulateReadableStream({
          initialDelayInMs: 150,
          chunkDelayInMs: 25,
          chunks: [
            { type: "text-start" as const, id: "t" },
            ...words.map((w) => ({ type: "text-delta" as const, id: "t", delta: w })),
            { type: "text-end" as const, id: "t" },
            {
              type: "finish" as const,
              finishReason: { unified: "stop" as const, raw: undefined },
              usage: {
                inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
                outputTokens: { total: words.length, text: words.length, reasoning: undefined },
              },
            },
          ],
        }),
      };
    },
  });
}
