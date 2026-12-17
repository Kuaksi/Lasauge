import "server-only";
import { anthropic } from "@ai-sdk/anthropic";
import { google } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";
import { generateText, streamText, type LanguageModel, type ToolSet } from "ai";
import { runCli, usesLogin } from "./cli";
import { hasApiKey, hasKey, member, mockMode, modelIdFor, panelFor, type Member } from "./providers";
import { canDraw, drawPicture, redrawCharacter } from "./art";
import { canCode, proposeCodeChange } from "./coder";
import { artUrl, NOTES_MARKER, PROVIDER_INFO, type ArtKey, type AskEvent, type PastTurn, type ProviderId, type Settings, type Source, type SpeakerId } from "./protocol";
import { route } from "./router";
import { loadSettings, sanitize, saveSettings } from "./settings";

type Emit = (e: AskEvent) => void;

const ANSWER_TOKENS = 1500;
const FINAL_TOKENS = 2500;

function ownerRules(s: Settings): string {
  const r = s.rules.trim();
  return r ? `\n\nThe owner of this assistant set these rules. Follow them in everything you write:\n${r}` : "";
}

function context(history: PastTurn[]): string {
  if (!history.length) return "";
  const turns = history.map((t) => `User: ${t.question}\n\nAssistant: ${t.answer}`);
  return `Conversation so far:\n\n${turns.join("\n\n---\n\n")}\n\n===\n\n`;
}

function describe(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/401|unauthori[sz]ed|invalid.*key|api key/i.test(msg)) return "The API key was rejected. Check it in your Vercel settings.";
  if (/429|rate limit|quota|insufficient|credit/i.test(msg)) return "Rate limit or quota reached for this provider.";
  if (/model.*(not found|does not exist)|404/i.test(msg)) return "This model id isn't available on your account. Pick another one in Settings.";
  return msg.slice(0, 300) || "Something went wrong.";
}

/** Streams one turn into the event stream. Returns the full text, or "" if the model failed. */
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

/** Searches the web with the first provider that has a search tool and a key. */
async function research(question: string, history: PastTurn[], s: Settings, signal: AbortSignal): Promise<{ notes: string; sources: Source[] } | null> {
  if (mockMode) {
    return {
      notes: "Mock research notes: two pages say the same thing [1][2].",
      sources: [
        { n: 1, title: "Example source one", url: "https://example.com/one" },
        { n: 2, title: "Example source two", url: "https://example.org/two" },
      ],
    };
  }
  const searchers: { id: ProviderId; tools: () => ToolSet }[] = [
    { id: "claude", tools: () => ({ web_search: anthropic.tools.webSearch_20260318({ maxUses: 4 }) }) },
    { id: "chatgpt", tools: () => ({ web_search: openai.tools.webSearch() }) },
    { id: "gemini", tools: () => ({ google_search: google.tools.googleSearch({}) }) },
  ];
  const notesOnly =
    "You are a research assistant. Search the web for the facts needed to answer the user's question, " +
    "focusing on anything recent or easy to get wrong. Write short, factual research notes (under 300 words). " +
    "Don't answer the question itself; just report what the sources say.";
  // Signed-in terminal apps search on their own; they list their sources at the end.
  for (const id of ["claude", "gemini"] as const) {
    if (!usesLogin(id) || !s.enabled.includes(id)) continue;
    try {
      const raw = await runCli(id, {
        system:
          `${notesOnly} Cite sources as [1], [2]… and end with a line "SOURCES:" followed by one line per source: ` +
          `"[n] Title | https://url". Use at most 8 sources.`,
        prompt: `${context(history)}Question: ${question}`,
        tools: "search",
        model: modelIdFor(id, s) || undefined,
        signal,
      });
      const [notes, list = ""] = raw.split(/\n\s*\**SOURCES:?\**\s*\n/i);
      const sources: Source[] = [];
      for (const line of list.split("\n")) {
        const m = line.match(/\[(\d+)\]\s*(.*?)\s*\|\s*(https?:\/\/\S+)/);
        if (m && sources.length < 8) sources.push({ n: Number(m[1]), title: m[2] || new URL(m[3]).hostname, url: m[3] });
      }
      return { notes: notes.trim(), sources };
    } catch (err) {
      if (signal.aborted) throw err;
      console.error(`web search with the ${id} login failed`, err);
    }
  }
  for (const sr of searchers) {
    if (!hasApiKey(sr.id) || usesLogin(sr.id)) continue;
    try {
      const result = await generateText({
        model: member(sr.id, s).model,
        tools: sr.tools(),
        instructions: notesOnly,
        prompt: `${context(history)}Question: ${question}`,
        maxOutputTokens: 1200,
        abortSignal: signal,
      });
      const seen = new Set<string>();
      const sources: Source[] = [];
      for (const src of result.sources) {
        if (src.sourceType !== "url" || seen.has(src.url) || sources.length >= 8) continue;
        seen.add(src.url);
        sources.push({ n: sources.length + 1, title: src.title || new URL(src.url).hostname, url: src.url });
      }
      return { notes: result.text, sources };
    } catch (err) {
      if (signal.aborted) throw err;
      console.error(`web search with ${sr.id} failed`, err);
    }
  }
  return null;
}

export async function runAsk(
  question: string,
  opts: { rebuttals: number; webSearch: boolean },
  history: PastTurn[],
  s: Settings,
  emit: Emit,
  signal: AbortSignal,
): Promise<void> {
  const panel = panelFor(s);
  if (!panel.length) {
    emit({ type: "abort", message: "No model is ready. Turn models on in Settings and add their API keys in Vercel." });
    return;
  }
  const writer: Member = (hasKey(s.writer) ? member(s.writer, s) : null) ?? panel[0];

  // Is this a question, or a request for Lasauge to change itself?
  emit({ type: "status", text: "Reading your message…" });
  const r = await route(question, history, s, writer, signal);
  if (r.action !== "chat") {
    await selfEdit(r, s, writer, emit, signal);
    return;
  }

  const ctx = context(history);
  const rules = ownerRules(s);
  const names = panel.map((d) => d.name).join(", ");

  // Web research, shared with every model.
  let web = "";
  let sources: Source[] = [];
  if (opts.webSearch) {
    emit({ type: "status", text: "Searching the web…" });
    const found = await research(question, history, s, signal);
    if (found) {
      sources = found.sources;
      emit({ type: "sources", sources, notes: found.notes });
      const list = sources.map((x) => `[${x.n}] ${x.title} (${x.url})`).join("\n");
      web = `\n\nWeb research notes:\n${found.notes}${list ? `\n\nSources (cite as [n]):\n${list}` : ""}`;
    } else {
      emit({ type: "status", text: "Web search isn't available (it needs a Claude, ChatGPT or Gemini key). Answering without it." });
    }
  }

  // Round 1: everyone answers on their own, in parallel.
  emit({ type: "status", text: `${panel.length} model${panel.length > 1 ? "s" : ""} answering…` });
  emit({ type: "round", round: 1, label: "Opening answers" });
  let latest = new Map<ProviderId, string>();
  const opening = await Promise.all(
    panel.map((d) =>
      speak(
        emit, 1, d.id, d.name, d.model,
        `You are ${d.name}, one of the AI models on a panel (${names}) whose answers will be debated and combined. ` +
          `Give your best answer. Be direct, take a clear position and keep it under about 300 words unless the question truly needs more. ` +
          `Use Markdown when it helps.${web ? " Use the web research where it's relevant and cite it as [n]." : ""}${rules}`,
        `${ctx}Question: ${question}${web}`,
        ANSWER_TOKENS, signal,
      ),
    ),
  );
  panel.forEach((d, i) => opening[i] && latest.set(d.id, opening[i]));

  // Rebuttal rounds: everyone reads the latest answers, critiques them and revises.
  for (let r = 0; r < opts.rebuttals && latest.size > 1; r++) {
    const round = r + 2;
    emit({ type: "status", text: `Debating, round ${r + 1} of ${opts.rebuttals}…` });
    emit({ type: "round", round, label: opts.rebuttals > 1 ? `Rebuttal ${r + 1}` : "Rebuttal" });
    const speakers = panel.filter((d) => latest.has(d.id));
    const transcript = speakers.map((d) => `### ${d.name}\n${latest.get(d.id)}`).join("\n\n");
    const replies = await Promise.all(
      speakers.map((d) =>
        speak(
          emit, round, d.id, d.name, d.model,
          `You are ${d.name}, debating ${speakers.filter((x) => x.id !== d.id).map((x) => x.name).join(", ")}. ` +
            `Read everyone's latest answers. Point out real mistakes or weak spots in the others' answers, ` +
            `say plainly where they are right and you were wrong, then give your improved answer. ` +
            `Don't argue for the sake of it: if you agree, say so and add what's missing. ` +
            `Format: a "**Critique**" section, then a "**Revised answer**" section. Keep it under about 300 words.${rules}`,
          `${ctx}Question: ${question}${web}\n\nRound ${round}. The panel's latest answers:\n\n${transcript}`,
          ANSWER_TOKENS, signal,
        ),
      ),
    );
    const next = new Map(latest);
    speakers.forEach((d, i) => replies[i] && next.set(d.id, replies[i]));
    latest = next;
  }

  if (!latest.size) {
    emit({ type: "abort", message: "None of the models could answer. Open the details to see why." });
    return;
  }

  // The final answer, in the assistant's own name and voice.
  emit({ type: "status", text: "Writing the answer…" });
  const finalRound = opts.rebuttals + 2;
  emit({ type: "round", round: finalRound, label: "Answer" });
  const positions = panel.filter((d) => latest.has(d.id)).map((d) => `### ${d.name}\n${latest.get(d.id)}`).join("\n\n");
  const personality = s.personality.trim();
  await speak(
    emit, finalRound, "final", s.name, writer.model,
    `You are ${s.name}, an AI assistant.${personality ? `\n\nYour personality and style:\n${personality}` : ""}\n\n` +
      `Behind the scenes a panel of AI models (${names}) answered the user's question and debated it. ` +
      `Using their final positions${web ? " and the web research" : ""}, write the final answer for the user in your own voice as ${s.name}. ` +
      `Keep what holds up and fix what the debate showed was wrong. Don't mention the panel or the debate unless the user asks about it.` +
      `${web ? " Cite web sources inline as [n] from the numbered list." : ""}\n\n` +
      `After the answer, write a line containing only ${NOTES_MARKER} and then short notes for the owner: ` +
      `**Agreed:** ..., **Disagreed:** ... (and who had the better argument), **Changed their mind:** ...${rules}`,
    `${ctx}Question: ${question}${web}\n\nThe panel's final positions:\n\n${positions}`,
    FINAL_TOKENS, signal,
  );
}

const ART_NAMES: Record<string, string> = { lasauge: "my portrait", "lasauge-working": "me at my computer" };
const SETTING_NAMES: Record<string, string> = {
  name: "name", personality: "personality", rules: "rules", enabled: "team", writer: "answer writer", rebuttals: "debate rounds", webSearch: "web search",
};

/** Lasauge changing its own settings, art or code, as asked in chat. */
async function selfEdit(
  r: Awaited<ReturnType<typeof route>>,
  s: Settings,
  writer: Member,
  emit: Emit,
  signal: AbortSignal,
): Promise<void> {
  const say = (text: string) => emit({ type: "reply", text });
  try {
    if (r.action === "settings" && r.settings) {
      const fresh = await loadSettings();
      const after = sanitize({ ...fresh, ...r.settings, art: fresh.art });
      const changed = (Object.keys(SETTING_NAMES) as (keyof Settings)[]).filter((k) => JSON.stringify(after[k]) !== JSON.stringify(fresh[k]));
      if (!changed.length) return say("That's already how I'm set up, so nothing changed.");
      await saveSettings(after);
      emit({ type: "settings", changed: changed.map((k) => SETTING_NAMES[k]), before: fresh });
      return say(r.reply || "Done!");
    }
    if (r.action === "art" && r.art) {
      if (!canDraw()) return say("I draw with Gemini, so I need GOOGLE_GENERATIVE_AI_API_KEY set in Vercel first.");
      const keys = [...new Set(r.art.who)] as ArtKey[];
      for (let i = 0; i < keys.length; i += 3) {
        await Promise.all(
          keys.slice(i, i + 3).map(async (key) => {
            const label = ART_NAMES[key] ?? PROVIDER_INFO[key as ProviderId].name;
            emit({ type: "status", text: `Gemini is drawing ${label}…` });
            const v = await redrawCharacter(s, key, r.art!.description, signal);
            emit({ type: "image", url: artUrl(key, v), caption: `New look: ${label}` });
          }),
        );
      }
      return say(`${r.reply || "Here's the new look!"} You can reset any picture in Settings.`);
    }
    if (r.action === "draw" && r.draw) {
      if (!canDraw()) return say("I draw with Gemini, so I need GOOGLE_GENERATIVE_AI_API_KEY set in Vercel first.");
      emit({ type: "status", text: "Gemini is drawing…" });
      const url = await drawPicture(s, r.draw.prompt, s.rules, signal);
      emit({ type: "image", url, caption: r.draw.prompt });
      return say(r.reply || "Here you go!");
    }
    if (r.action === "code" && r.code) {
      if (!canCode()) {
        return say("To change my own code I need GITHUB_TOKEN and GITHUB_REPO set in Vercel. Then I can open a pull request for you to approve.");
      }
      const res = await proposeCodeChange(writer, r.code.request, s.rules, (text) => emit({ type: "status", text }), signal);
      emit({ type: "code", prUrl: res.prUrl, title: res.title, files: res.files });
      return say(`${r.reply || "I wrote the change."} It's waiting for you as a pull request: nothing changes until you merge it.${res.summary ? `\n\n${res.summary}` : ""}`);
    }
    say("I wasn't sure what to change. Could you say it another way?");
  } catch (err) {
    if (signal.aborted) throw err;
    console.error(`self-edit (${r.action}) failed`, err);
    say(`I tried, but it didn't work: ${describe(err)}`);
  }
}
