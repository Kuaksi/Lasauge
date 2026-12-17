import "server-only";
import { streamText, type LanguageModel } from "ai";
import { activeDebaters, type ActiveDebater } from "./debaters";
import type { DebateEvent, PastTurn, SpeakerId } from "./protocol";

type Emit = (e: DebateEvent) => void;

const ANSWER_TOKENS = 1500;
const VERDICT_TOKENS = 2000;

function context(history: PastTurn[]): string {
  if (!history.length) return "";
  const turns = history.map((t, i) => `Earlier question ${i + 1}: ${t.question}\nFinal answer the panel agreed on:\n${t.verdict}`);
  return `Conversation so far (for context):\n\n${turns.join("\n\n---\n\n")}\n\n===\n\n`;
}

function others(me: ActiveDebater, all: ActiveDebater[]) {
  return all.filter((d) => d.id !== me.id).map((d) => d.name);
}

/** Streams one speaker's turn into the event stream and returns the full text ("" on failure). */
async function speak(
  emit: Emit,
  round: number,
  speaker: SpeakerId,
  name: string,
  model: LanguageModel,
  instructions: string,
  prompt: string,
  maxOutputTokens: number,
  signal: AbortSignal,
): Promise<string> {
  emit({ type: "start", round, speaker, name });
  let text = "";
  try {
    const result = streamText({ model, instructions, prompt, maxOutputTokens, abortSignal: signal });
    for await (const part of result.stream) {
      if (part.type === "text-delta" && part.text) {
        text += part.text;
        emit({ type: "delta", round, speaker, text: part.text });
      } else if (part.type === "error") {
        throw part.error;
      }
    }
    if (!text.trim()) throw new Error("Returned an empty answer.");
    emit({ type: "end", round, speaker });
    return text;
  } catch (err) {
    if (signal.aborted) throw err;
    emit({ type: "fail", round, speaker, message: describe(err) });
    return "";
  }
}

function describe(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/401|unauthori[sz]ed|invalid.*key|api key/i.test(msg)) return "The API key was rejected. Check it in your settings.";
  if (/429|rate limit|quota|insufficient/i.test(msg)) return "Rate limit or quota reached for this provider.";
  if (/model.*(not found|does not exist)|404/i.test(msg)) return "This model id isn't available on your account. Set a different one.";
  return msg.slice(0, 300) || "Something went wrong.";
}

export async function runDebate(
  question: string,
  rebuttals: number,
  history: PastTurn[],
  emit: Emit,
  signal: AbortSignal,
): Promise<void> {
  const panel = activeDebaters();
  if (!panel.length) {
    emit({ type: "abort", message: "No API keys are set. Add at least one of ANTHROPIC_API_KEY, OPENAI_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY." });
    return;
  }
  const ctx = context(history);
  const names = panel.map((d) => d.name).join(", ");

  // Round 1: everyone answers on their own, in parallel.
  emit({ type: "round", round: 1, label: "Opening answers" });
  let latest = new Map<ActiveDebater["id"], string>();
  const opening = await Promise.all(
    panel.map((d) =>
      speak(
        emit, 1, d.id, d.name, d.model,
        `You are ${d.name}, one of the AI models on a panel (${names}) that will debate the user's question. ` +
          `Give your best answer. Be direct, take a clear position and keep it under about 300 words unless the question truly needs more. ` +
          `Use Markdown for structure when it helps.`,
        `${ctx}Question: ${question}`,
        ANSWER_TOKENS, signal,
      ),
    ),
  );
  panel.forEach((d, i) => opening[i] && latest.set(d.id, opening[i]));

  // Rebuttal rounds: each debater reads everyone's latest answers, critiques and revises.
  for (let r = 0; r < rebuttals && latest.size > 1; r++) {
    const round = r + 2;
    emit({ type: "round", round, label: rebuttals > 1 ? `Rebuttal ${r + 1}` : "Rebuttal" });
    const speakers = panel.filter((d) => latest.has(d.id));
    const transcript = speakers.map((d) => `### ${d.name}\n${latest.get(d.id)}`).join("\n\n");
    const replies = await Promise.all(
      speakers.map((d) =>
        speak(
          emit, round, d.id, d.name, d.model,
          `You are ${d.name}, debating ${others(d, speakers).join(" and ")}. ` +
            `Read everyone's latest answers. Point out real mistakes or weak spots in the others' answers, ` +
            `say plainly where they are right and you were wrong, and then give your improved answer. ` +
            `Don't argue for the sake of it: if you agree, say so and add what's missing. ` +
            `Format: a "**Critique**" section, then a "**Revised answer**" section. Keep it under about 300 words.`,
          `${ctx}Question: ${question}\n\nRound ${round}. The panel's latest answers:\n\n${transcript}`,
          ANSWER_TOKENS, signal,
        ),
      ),
    );
    const next = new Map(latest);
    speakers.forEach((d, i) => replies[i] && next.set(d.id, replies[i]));
    latest = next;
  }

  // Verdict: a moderator turns the debate into one final answer.
  if (!latest.size) {
    emit({ type: "abort", message: "None of the models could answer. See the errors above." });
    return;
  }
  const verdictRound = rebuttals + 2;
  emit({ type: "round", round: verdictRound, label: "Verdict" });
  const judge = panel.find((d) => d.id === "claude" && latest.has(d.id)) ?? panel.find((d) => latest.has(d.id))!;
  const finalTranscript = panel
    .filter((d) => latest.has(d.id))
    .map((d) => `### ${d.name}\n${latest.get(d.id)}`)
    .join("\n\n");
  await speak(
    emit, verdictRound, "moderator", `Moderator (${judge.name})`, judge.model,
    `You are the moderator of a debate between AI models (${names}). You did not take part; judge fairly, ` +
      `including when one of the debaters shares your name. Write the final answer for the user.\n` +
      `Format exactly:\n## Final answer\n(the best answer, combining what holds up)\n` +
      `## Where they agreed\n## Where they disagreed\n(and who had the better argument)\n## Who changed their mind\n` +
      `Keep it clear and concise.`,
    `${ctx}Question: ${question}\n\nThe debaters' final positions:\n\n${finalTranscript}`,
    VERDICT_TOKENS, signal,
  );
}
