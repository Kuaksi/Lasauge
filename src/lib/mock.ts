import "server-only";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { NOTES_MARKER } from "./protocol";

/** A fake model that streams a canned reply, for building the UI without API keys. */
export function mockModel(name: string) {
  return new MockLanguageModelV4({
    doStream: async (options) => {
      const prompt = JSON.stringify(options.prompt);
      const text = prompt.includes("final answer for the user")
        ? `Here's the short version: this is a **mock** answer, written so you can try the app without API keys. Sources back it up [1].\n\n- The panel agreed on the main point\n- One detail was debated\n\n${NOTES_MARKER}\n**Agreed:** the main point.\n\n**Disagreed:** how much detail matters. Grok had the better argument.\n\n**Changed their mind:** ChatGPT, after Gemini's critique.`
        : prompt.includes("Round ")
          ? `**Critique**\n\nThe others make fair points, but one of them skipped an important caveat.\n\n**Revised answer**\n\n${name} keeps its position, adding the caveat the others raised.`
          : prompt.includes("research assistant")
            ? `Mock research notes: two pages say the same thing [1][2].`
            : `${name} here. My opening answer: this is a **mock** reply.\n\n- First point\n- Second point`;
      const words = text.split(/(?<= )/);
      return {
        stream: simulateReadableStream({
          initialDelayInMs: 150,
          chunkDelayInMs: 20,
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
