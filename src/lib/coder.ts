import "server-only";
import { generateText, isStepCount, tool } from "ai";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { runCli, usesLogin } from "./cli";
import { mockMode, type Member } from "./providers";

const run = promisify(execFile);

/** Lasauge editing its own code: reads the repo on GitHub, writes changes, opens a pull request.
 * Nothing changes in the live app until the owner reviews and merges the pull request. */

const MAX_FILE = 200_000;
const MAX_CHANGED = 30;
const BLOCKED = [/^\.env/, /(^|\/)\.git\//, /^node_modules\//, /^\.next\//, /\.(pem|key)$/i];

export const canCode = () => mockMode || Boolean(process.env.GITHUB_TOKEN && process.env.GITHUB_REPO);

type Gh = { repo: string; base: string; token: string };

async function gh<T>(g: Gh, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`https://api.github.com/repos/${g.repo}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${g.token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  if (!res.ok) throw new Error(`GitHub ${res.status} on ${path}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

function safePath(p: string): string | null {
  const clean = p.trim().replace(/^\.?\/+/, "");
  if (!clean || clean.includes("..") || BLOCKED.some((r) => r.test(clean))) return null;
  return clean;
}

export type CodeResult = { prUrl: string; title: string; files: string[]; summary: string };

export async function proposeCodeChange(
  writer: Member,
  request: string,
  rules: string,
  onStatus: (text: string) => void,
  signal: AbortSignal,
): Promise<CodeResult> {
  if (mockMode) {
    onStatus("Reading my own code…");
    await new Promise((r) => setTimeout(r, 600));
    return { prUrl: "https://github.com/example/lasauge/pull/1", title: `Mock change: ${request.slice(0, 50)}`, files: ["src/components/Chat.tsx"], summary: "Mock mode: no real pull request was opened." };
  }
  const g: Gh = { repo: process.env.GITHUB_REPO!, token: process.env.GITHUB_TOKEN!, base: process.env.GITHUB_BASE || "main" };

  onStatus("Reading my own code…");
  const ref = await gh<{ object: { sha: string } }>(g, `/git/ref/heads/${g.base}`);
  const baseSha = ref.object.sha;
  const tree = await gh<{ tree: { path: string; type: string; size?: number }[] }>(g, `/git/trees/${baseSha}?recursive=1`);
  const files = tree.tree.filter((t) => t.type === "blob" && safePath(t.path)).map((t) => `${t.path} (${t.size ?? 0} bytes)`);

  const instructions =
    "You are Lasauge, an AI assistant web app, editing your own source code. The app is Next.js (App Router, see AGENTS.md), " +
    "React, TypeScript, Tailwind and the Vercel AI SDK. Make the smallest correct change that does what the owner asked. " +
    "Read the files you need before changing them, keep the existing style. " +
    "Don't touch secrets or environment files. When done, reply with a pull-request title on the first line, then a short " +
    `plain-language summary of what changed and anything the owner should check.${rules.trim() ? `\n\nOwner's rules:\n${rules.trim()}` : ""}`;

  let changes: Map<string, string | null>;
  let replyText: string;
  if (usesLogin("claude")) {
    // Signed in to Claude: let Claude Code edit a fresh copy of the repo, then collect what it changed.
    ({ changes, replyText } = await editWithClaudeCode(g, baseSha, request, instructions, onStatus, signal));
  } else if (usesLogin(writer.id)) {
    throw new Error("Changing my code through a login needs Claude signed in (CLAUDE_LOGIN=1), or an API key for the writer.");
  } else {
    ({ changes, replyText } = await editWithTools(g, baseSha, writer, request, instructions, files, onStatus, signal));
  }

  if (!changes.size) throw new Error(replyText.trim() || "I couldn't work out a change to make.");

  onStatus("Opening a pull request…");
  const [firstLine, ...rest] = replyText.trim().split("\n");
  const title = (firstLine || `Lasauge: ${request}`).replace(/^#+\s*|\*\*/g, "").slice(0, 100);
  const summary = rest.join("\n").trim();
  const entries = [...changes.entries()];
  const blobs = await Promise.all(
    entries.map(async ([path, content]) =>
      content === null
        ? { path, mode: "100644", type: "blob", sha: null }
        : { path, mode: "100644", type: "blob", sha: (await gh<{ sha: string }>(g, "/git/blobs", { method: "POST", body: JSON.stringify({ content, encoding: "utf-8" }) })).sha },
    ),
  );
  const baseCommit = await gh<{ tree: { sha: string } }>(g, `/git/commits/${baseSha}`);
  const newTree = await gh<{ sha: string }>(g, "/git/trees", { method: "POST", body: JSON.stringify({ base_tree: baseCommit.tree.sha, tree: blobs }) });
  const commit = await gh<{ sha: string }>(g, "/git/commits", {
    method: "POST",
    body: JSON.stringify({ message: `${title}\n\nRequested in chat: ${request}`, tree: newTree.sha, parents: [baseSha] }),
  });
  const branch = `lasauge/${Date.now().toString(36)}`;
  await gh(g, "/git/refs", { method: "POST", body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: commit.sha }) });
  const pr = await gh<{ html_url: string }>(g, "/pulls", {
    method: "POST",
    body: JSON.stringify({
      title,
      head: branch,
      base: g.base,
      body: `**Requested in chat:** ${request}\n\n${summary}\n\n---\nWritten by Lasauge. Nothing changes in the live app until you merge this.`,
    }),
  });
  return { prUrl: pr.html_url, title, files: entries.map(([p]) => p), summary };
}

type Edits = { changes: Map<string, string | null>; replyText: string };

/** API models: edit through readFile / writeFile / deleteFile tools backed by the GitHub API. */
async function editWithTools(
  g: Gh,
  baseSha: string,
  writer: Member,
  request: string,
  instructions: string,
  files: string[],
  onStatus: (text: string) => void,
  signal: AbortSignal,
): Promise<Edits> {
  const changes = new Map<string, string | null>(); // path -> new content, or null to delete
  const read = async (path: string) => {
    if (changes.has(path)) return changes.get(path) ?? "(deleted in this change)";
    const f = await gh<{ content?: string; encoding?: string; size: number }>(g, `/contents/${encodeURIComponent(path).replace(/%2F/g, "/")}?ref=${baseSha}`);
    if (!f.content || f.size > MAX_FILE) return "(file too large or not text)";
    return Buffer.from(f.content, "base64").toString("utf8");
  };

  const result = await generateText({
    model: writer.model,
    abortSignal: signal,
    stopWhen: isStepCount(40),
    maxOutputTokens: 16000,
    instructions: `${instructions}\n\nWrite complete file contents with writeFile.`,
    prompt: `The owner asked: ${request}\n\nFiles in the repository:\n${files.join("\n")}`,
    tools: {
      readFile: tool({
        description: "Read a file from the repository.",
        inputSchema: z.object({ path: z.string() }),
        execute: async ({ path }) => {
          const p = safePath(path);
          if (!p) return "That path is not allowed.";
          onStatus(`Reading ${p}…`);
          return read(p).catch((e: Error) => `Couldn't read it: ${e.message}`);
        },
      }),
      writeFile: tool({
        description: "Create or replace a file with its complete new contents.",
        inputSchema: z.object({ path: z.string(), content: z.string() }),
        execute: async ({ path, content }) => {
          const p = safePath(path);
          if (!p) return "That path is not allowed.";
          if (content.length > MAX_FILE) return "File too large.";
          if (!changes.has(p) && changes.size >= MAX_CHANGED) return "Too many files changed already.";
          onStatus(`Editing ${p}…`);
          changes.set(p, content);
          return "Saved.";
        },
      }),
      deleteFile: tool({
        description: "Delete a file.",
        inputSchema: z.object({ path: z.string() }),
        execute: async ({ path }) => {
          const p = safePath(path);
          if (!p) return "That path is not allowed.";
          changes.set(p, null);
          return "Deleted.";
        },
      }),
    },
  });

  return { changes, replyText: result.text };
}

/** Claude login: download the repo at baseSha, let Claude Code edit it, and read back the changed files. */
async function editWithClaudeCode(g: Gh, baseSha: string, request: string, instructions: string, onStatus: (text: string) => void, signal: AbortSignal): Promise<Edits> {
  const dir = await mkdtemp(join(tmpdir(), "lasauge-code-"));
  try {
    onStatus("Downloading my code…");
    const res = await fetch(`https://api.github.com/repos/${g.repo}/tarball/${baseSha}`, {
      headers: { Authorization: `Bearer ${g.token}`, Accept: "application/vnd.github+json" },
      signal,
    });
    if (!res.ok) throw new Error(`GitHub ${res.status} downloading the code`);
    await writeFile(join(dir, "code.tgz"), Buffer.from(await res.arrayBuffer()));
    const src = join(dir, "src");
    await run("mkdir", ["-p", src]);
    await run("tar", ["-xzf", join(dir, "code.tgz"), "-C", src, "--strip-components=1"]);
    // A throwaway git repo, only to see what Claude changed.
    const git = (...args: string[]) => run("git", ["-c", "user.name=lasauge", "-c", "user.email=lasauge@localhost", ...args], { cwd: src, maxBuffer: 20_000_000 });
    await git("init", "-q");
    await git("add", "-A");
    await git("commit", "-qm", "base");

    onStatus("Claude Code is editing…");
    const replyText = await runCli("claude", {
      system: instructions,
      prompt: `The owner asked: ${request}`,
      tools: "edit",
      cwd: src,
      signal,
      timeoutMs: 10 * 60_000,
      onTool: (name, input) => {
        const p = (input as { file_path?: string })?.file_path?.replace(src + "/", "");
        if (p) onStatus(`${name === "Read" ? "Reading" : "Editing"} ${p}…`);
      },
    });

    await git("add", "-A");
    const { stdout } = await git("diff", "--cached", "--name-status", "--no-renames", "HEAD");
    const changes = new Map<string, string | null>();
    for (const line of stdout.split("\n").filter(Boolean)) {
      const [status, path] = line.split("\t");
      const p = safePath(path ?? "");
      if (!p) continue;
      if (changes.size >= MAX_CHANGED) break;
      if (status === "D") changes.set(p, null);
      else {
        const content = await readFile(join(src, p), "utf8");
        if (content.length <= MAX_FILE) changes.set(p, content);
      }
    }
    return { changes, replyText };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
