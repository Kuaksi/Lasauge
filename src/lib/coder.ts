import "server-only";
import { generateText, isStepCount, tool } from "ai";
import { z } from "zod";
import { mockMode, type Member } from "./providers";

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
    instructions:
      "You are Lasauge, an AI assistant web app, editing your own source code. The app is Next.js (App Router, see AGENTS.md), " +
      "React, TypeScript, Tailwind and the Vercel AI SDK. Make the smallest correct change that does what the owner asked. " +
      "Read the files you need before changing them, keep the existing style, and write complete file contents with writeFile. " +
      "Don't touch secrets or environment files. When done, reply with a pull-request title on the first line, then a short " +
      `plain-language summary of what changed and anything the owner should check.${rules.trim() ? `\n\nOwner's rules:\n${rules.trim()}` : ""}`,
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

  if (!changes.size) throw new Error(result.text.trim() || "I couldn't work out a change to make.");

  onStatus("Opening a pull request…");
  const [firstLine, ...rest] = result.text.trim().split("\n");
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
