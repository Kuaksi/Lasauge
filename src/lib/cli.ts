import "server-only";
import type { LanguageModelV4, LanguageModelV4CallOptions, LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** "Log in instead of API keys": on a machine you run yourself (like a Raspberry Pi), Lasauge can talk to
 * Claude and Gemini through their official terminal apps, `claude` (Claude Code) and `gemini` (Gemini CLI),
 * signed in with your own Claude and Google accounts, so your Pro plans pay instead of API keys.
 * Turn it on with CLAUDE_LOGIN=1 and/or GEMINI_LOGIN=1. It can't work on Vercel. */

export type LoginId = "claude" | "gemini";

export const usesLogin = (id: string): id is LoginId =>
  (id === "claude" && process.env.CLAUDE_LOGIN === "1") || (id === "gemini" && process.env.GEMINI_LOGIN === "1");

const BIN: Record<LoginId, () => string> = {
  claude: () => process.env.CLAUDE_BIN || "claude",
  gemini: () => process.env.GEMINI_BIN || "gemini",
};

// Each terminal app is a separate program using a few hundred MB, so a Pi runs only a couple at a time.
const MAX_AT_ONCE = Number(process.env.LOGIN_MAX_AT_ONCE) || 2;
const running: Record<LoginId, number> = { claude: 0, gemini: 0 };
const waiting: Record<LoginId, (() => void)[]> = { claude: [], gemini: [] };

async function slot(id: LoginId): Promise<() => void> {
  if (running[id] >= MAX_AT_ONCE) await new Promise<void>((r) => waiting[id].push(r));
  running[id]++;
  return () => {
    running[id]--;
    waiting[id].shift()?.();
  };
}

// An empty folder to run in, so the apps don't pick up project files or instructions from wherever the server started.
let emptyDir: string | null = null;
const scratch = () => (emptyDir ??= mkdtempSync(join(tmpdir(), "lasauge-")));

export type CliRun = {
  system: string;
  prompt: string;
  model?: string;
  /** "search": allow web search only. "edit": allow reading and editing files in `cwd` (Claude only). */
  tools?: "none" | "search" | "edit";
  cwd?: string;
  onDelta?: (text: string) => void;
  onTool?: (name: string, input: unknown) => void;
  signal?: AbortSignal;
  timeoutMs?: number;
};

function claudeArgs(r: CliRun): string[] {
  const tools = r.tools === "search" ? ["WebSearch", "WebFetch"] : r.tools === "edit" ? ["Read", "Edit", "Write", "Glob", "Grep"] : [];
  return [
    "-p",
    "--output-format", "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--no-session-persistence",
    "--setting-sources", "",
    "--strict-mcp-config",
    "--system-prompt", r.system,
    "--tools", tools.join(","),
    ...(tools.length ? ["--allowedTools", ...tools] : []),
    ...(r.tools === "edit" ? ["--permission-mode", "acceptEdits"] : []),
    ...(r.model ? ["--model", r.model] : []),
  ];
}

function geminiArgs(r: CliRun): string[] {
  // The prompt goes in on stdin; -p switches on headless mode and is appended after it.
  return ["-p", "Follow the instructions and answer the request above.", "--output-format", "stream-json", ...(r.model ? ["--model", r.model] : [])];
}

/** Runs one request through a signed-in terminal app and returns the full reply text. */
export async function runCli(id: LoginId, r: CliRun): Promise<string> {
  const release = await slot(id);
  try {
    return await new Promise<string>((resolve, reject) => {
      const env = { ...process.env };
      // Make sure the apps use your login, not an API key that happens to be set for other features.
      delete env.ANTHROPIC_API_KEY;
      delete env.GEMINI_API_KEY;
      delete env.GOOGLE_API_KEY;
      const child = spawn(BIN[id](), id === "claude" ? claudeArgs(r) : geminiArgs(r), {
        cwd: r.cwd ?? scratch(),
        env,
        stdio: ["pipe", "pipe", "pipe"],
      });
      let text = "";
      let final: string | null = null;
      let failure: string | null = null;
      let buf = "";
      let stderr = "";
      const timer = setTimeout(() => child.kill("SIGTERM"), r.timeoutMs ?? 5 * 60_000);
      const onAbort = () => child.kill("SIGTERM");
      r.signal?.addEventListener("abort", onAbort, { once: true });

      const handle = (line: string) => {
        let ev: Record<string, unknown>;
        try {
          ev = JSON.parse(line);
        } catch {
          return; // the apps sometimes print plain notices; skip them
        }
        if (id === "claude") {
          if (ev.type === "stream_event" && ev.parent_tool_use_id == null) {
            const e = ev.event as { type?: string; delta?: { type?: string; text?: string } };
            if (e?.type === "content_block_delta" && e.delta?.type === "text_delta" && e.delta.text) {
              text += e.delta.text;
              r.onDelta?.(e.delta.text);
            }
            if (e?.type === "message_start" && text && !text.endsWith("\n")) {
              // A new message after a tool call: keep paragraphs apart.
              text += "\n\n";
              r.onDelta?.("\n\n");
            }
          } else if (ev.type === "assistant") {
            const content = (ev.message as { content?: { type: string; name?: string; input?: unknown }[] })?.content ?? [];
            for (const c of content) if (c.type === "tool_use" && c.name) r.onTool?.(c.name, c.input);
          } else if (ev.type === "result") {
            if (ev.is_error) failure = String(ev.result || ev.subtype || "Claude reported an error.");
            else if (typeof ev.result === "string") final = ev.result;
          }
        } else {
          if (ev.type === "message" && ev.role === "assistant" && typeof ev.content === "string") {
            text += ev.content;
            r.onDelta?.(ev.content);
          } else if (ev.type === "tool_use" && typeof ev.tool_name === "string") {
            r.onTool?.(ev.tool_name, ev.parameters);
          } else if (ev.type === "error") {
            failure = String((ev as { message?: unknown }).message ?? "Gemini reported an error.");
          } else if (ev.type === "result" && ev.status === "error") {
            failure = String((ev.error as { message?: unknown })?.message ?? "Gemini reported an error.");
          }
        }
      };

      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (d: string) => {
        buf += d;
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (line) handle(line);
        }
      });
      child.stderr.setEncoding("utf8");
      child.stderr.on("data", (d: string) => (stderr = (stderr + d).slice(-2000)));
      child.on("error", (err: NodeJS.ErrnoException) => {
        clearTimeout(timer);
        reject(
          new Error(
            err.code === "ENOENT"
              ? `The ${id === "claude" ? "Claude Code (claude)" : "Gemini CLI (gemini)"} app isn't installed on this machine.`
              : err.message,
          ),
        );
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        r.signal?.removeEventListener("abort", onAbort);
        if (buf.trim()) handle(buf.trim());
        if (r.signal?.aborted) return reject(new Error("Stopped."));
        if (failure) return reject(new Error(explain(id, failure)));
        if (code !== 0 && !text) return reject(new Error(explain(id, stderr.trim() || `exited with code ${code}`)));
        resolve(final ?? text);
      });
      child.stdin.end(id === "gemini" ? `<instructions>\n${r.system}\n</instructions>\n\n${r.prompt}\n` : r.prompt);
    });
  } finally {
    release();
  }
}

function explain(id: LoginId, msg: string): string {
  if (/log ?in|auth|credential|sign in|oauth|401/i.test(msg)) {
    return `${id === "claude" ? "Claude" : "Gemini"} isn't signed in on this machine. Run \`${id}\` once in a terminal there and sign in. (${msg.slice(0, 200)})`;
  }
  if (/usage limit|rate limit|quota|429/i.test(msg)) return `Your ${id === "claude" ? "Claude" : "Gemini"} plan's usage limit was hit. (${msg.slice(0, 200)})`;
  return msg.slice(0, 400);
}

/** Flattens the AI SDK prompt into one system text and one conversation text for a terminal app. */
function flatten(options: LanguageModelV4CallOptions): { system: string; prompt: string } {
  const system: string[] = [];
  const turns: string[] = [];
  for (const m of options.prompt) {
    if (m.role === "system") system.push(m.content);
    else if (m.role === "user" || m.role === "assistant") {
      const t = m.content.map((p) => (p.type === "text" ? p.text : "")).join("");
      turns.push(options.prompt.filter((x) => x.role !== "system").length > 1 ? `${m.role === "user" ? "User" : "Assistant"}: ${t}` : t);
    }
  }
  if (options.responseFormat?.type === "json") {
    system.push(
      "Reply with only one JSON object, with no code fences and no other text." +
        (options.responseFormat.schema ? ` It must match this JSON schema:\n${JSON.stringify(options.responseFormat.schema)}` : ""),
    );
  }
  return { system: system.join("\n\n"), prompt: turns.join("\n\n") };
}

const stripFences = (t: string) => t.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");

const noUsage = {
  inputTokens: { total: undefined, noCache: undefined, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: undefined, text: undefined, reasoning: undefined },
};

/** An AI SDK model that runs through a signed-in terminal app. Plain text only: no tool calls. */
export function cliModel(id: LoginId, modelId: string): LanguageModelV4 {
  const check = (options: LanguageModelV4CallOptions) => {
    if (options.tools?.length) throw new Error(`${id === "claude" ? "Claude" : "Gemini"} through the login can't use this app's tools.`);
  };
  return {
    specificationVersion: "v4",
    provider: `${id}-login`,
    modelId: modelId || "default",
    supportedUrls: {},
    async doGenerate(options) {
      check(options);
      const { system, prompt } = flatten(options);
      let text = await runCli(id, { system, prompt, model: modelId || undefined, signal: options.abortSignal });
      if (options.responseFormat?.type === "json") text = stripFences(text);
      return {
        content: [{ type: "text", text }],
        finishReason: { unified: "stop", raw: undefined },
        usage: noUsage,
        warnings: [],
      };
    },
    async doStream(options) {
      check(options);
      const { system, prompt } = flatten(options);
      const stream = new ReadableStream<LanguageModelV4StreamPart>({
        start(controller) {
          controller.enqueue({ type: "stream-start", warnings: [] });
          controller.enqueue({ type: "text-start", id: "t" });
          runCli(id, {
            system,
            prompt,
            model: modelId || undefined,
            signal: options.abortSignal,
            onDelta: (delta) => controller.enqueue({ type: "text-delta", id: "t", delta }),
          }).then(
            () => {
              controller.enqueue({ type: "text-end", id: "t" });
              controller.enqueue({ type: "finish", finishReason: { unified: "stop", raw: undefined }, usage: noUsage });
              controller.close();
            },
            (error: unknown) => {
              controller.enqueue({ type: "error", error });
              controller.enqueue({ type: "finish", finishReason: { unified: "error", raw: undefined }, usage: noUsage });
              controller.close();
            },
          );
        },
      });
      return { stream };
    },
  };
}
