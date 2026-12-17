"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { DebateEvent, PastTurn, SpeakerId } from "@/lib/protocol";
import { MAX_REBUTTALS } from "@/lib/protocol";

type PanelMember = { id: SpeakerId; name: string; modelId: string; ready: boolean; keyVar: string };
type Turn = { speaker: SpeakerId; name: string; text: string; state: "live" | "done" | "failed"; error?: string };
type Round = { round: number; label: string; turns: Turn[] };
type Debate = {
  id: string;
  question: string;
  rebuttals: number;
  rounds: Round[];
  state: "live" | "done" | "stopped" | "failed";
  note?: string;
};

const COLOR: Record<SpeakerId, string> = {
  claude: "var(--claude)",
  chatgpt: "var(--chatgpt)",
  gemini: "var(--gemini)",
  moderator: "var(--moderator)",
};
const STORE = "trio-thread-v1";

function verdictOf(d: Debate): string {
  const t = d.rounds.at(-1)?.turns.find((x) => x.speaker === "moderator");
  return t?.state === "done" ? t.text : "";
}

function apply(d: Debate, e: DebateEvent): Debate {
  const rounds = d.rounds.map((r) => ({ ...r, turns: r.turns.slice() }));
  const turnOf = (round: number, speaker: SpeakerId) => {
    const r = rounds.find((x) => x.round === round);
    const i = r?.turns.findIndex((t) => t.speaker === speaker) ?? -1;
    return r && i >= 0 ? { r, i } : null;
  };
  switch (e.type) {
    case "round":
      rounds.push({ round: e.round, label: e.label, turns: [] });
      return { ...d, rounds };
    case "start": {
      const r = rounds.find((x) => x.round === e.round);
      r?.turns.push({ speaker: e.speaker, name: e.name, text: "", state: "live" });
      return { ...d, rounds };
    }
    case "delta": {
      const at = turnOf(e.round, e.speaker);
      if (at) at.r.turns[at.i] = { ...at.r.turns[at.i], text: at.r.turns[at.i].text + e.text };
      return { ...d, rounds };
    }
    case "end": {
      const at = turnOf(e.round, e.speaker);
      if (at) at.r.turns[at.i] = { ...at.r.turns[at.i], state: "done" };
      return { ...d, rounds };
    }
    case "fail": {
      const at = turnOf(e.round, e.speaker);
      if (at) at.r.turns[at.i] = { ...at.r.turns[at.i], state: "failed", error: e.message };
      return { ...d, rounds };
    }
    case "done":
      return { ...d, rounds, state: d.state === "live" ? "done" : d.state };
    case "abort":
      return { ...d, rounds, state: "failed", note: e.message };
  }
}

function load(): Debate[] {
  try {
    const raw = localStorage.getItem(STORE);
    const list = raw ? (JSON.parse(raw) as Debate[]) : [];
    return Array.isArray(list) ? list.filter((d) => d.state !== "live") : [];
  } catch {
    return [];
  }
}

export default function DebateApp({ panel }: { panel: PanelMember[] }) {
  const router = useRouter();
  const [thread, setThread] = useState<Debate[]>([]);
  const [question, setQuestion] = useState("");
  const [rebuttals, setRebuttals] = useState(1);
  const [loaded, setLoaded] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const live = thread.some((d) => d.state === "live");
  const readyCount = panel.filter((p) => p.ready).length;

  useEffect(() => {
    // Restore the last conversation from this browser (a convenience only).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setThread(load());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded || live) return;
    try {
      localStorage.setItem(STORE, JSON.stringify(thread.slice(-10)));
    } catch {
      // Storage full or blocked: the thread just won't survive a reload.
    }
  }, [thread, loaded, live]);

  const roundCount = thread.at(-1)?.rounds.length ?? 0;
  useEffect(() => {
    if (roundCount) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [roundCount, thread.length]);

  function update(id: string, fn: (d: Debate) => Debate) {
    setThread((t) => t.map((d) => (d.id === id ? fn(d) : d)));
  }

  async function ask() {
    const q = question.trim();
    if (!q || live) return;
    const history: PastTurn[] = thread
      .map((d) => ({ question: d.question, verdict: verdictOf(d) }))
      .filter((t) => t.verdict);
    const id = crypto.randomUUID();
    setThread((t) => [...t, { id, question: q, rebuttals, rounds: [], state: "live" }]);
    setQuestion("");
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const res = await fetch("/api/debate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, rebuttals, history }),
        signal: ac.signal,
      });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      if (!res.ok || !res.body) {
        const msg = (await res.json().catch(() => null))?.error ?? `The server answered ${res.status}.`;
        update(id, (d) => ({ ...d, state: "failed", note: msg }));
        return;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        const events = lines.filter(Boolean).map((l) => JSON.parse(l) as DebateEvent);
        if (events.length) update(id, (d) => events.reduce(apply, d));
      }
      update(id, (d) => (d.state === "live" ? { ...d, state: "failed", note: "The connection closed before the debate finished." } : d));
    } catch {
      update(id, (d) =>
        d.state === "live"
          ? ac.signal.aborted
            ? { ...d, state: "stopped", note: "You stopped this debate." }
            : { ...d, state: "failed", note: "Lost the connection to the server." }
          : d,
      );
    } finally {
      abortRef.current = null;
    }
  }

  async function logout() {
    await fetch("/api/login", { method: "DELETE" }).catch(() => null);
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--line)] py-3">
        <h1 className="text-lg font-semibold">Trio</h1>
        <ul className="flex flex-wrap gap-2 text-xs">
          {panel.map((p) => (
            <li
              key={p.id}
              title={p.ready ? p.modelId : `Add ${p.keyVar} to turn ${p.name} on`}
              className="flex items-center gap-1.5 rounded-full border border-[var(--line)] px-2.5 py-1"
              style={{ opacity: p.ready ? 1 : 0.55 }}
            >
              <span className="size-2 rounded-full" style={{ background: COLOR[p.id] }} />
              {p.name}
              <span className="text-[var(--muted)]">{p.ready ? p.modelId : "no key"}</span>
            </li>
          ))}
        </ul>
        <div className="ml-auto flex gap-2 text-sm">
          {thread.length > 0 && (
            <button disabled={live} onClick={() => setThread([])} className="rounded-md px-2 py-1 text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-40">
              New conversation
            </button>
          )}
          <button onClick={logout} className="rounded-md px-2 py-1 text-[var(--muted)] hover:text-[var(--ink)]">
            Log out
          </button>
        </div>
      </header>

      <main className="flex-1 py-6">
        {thread.length === 0 && (
          <div className="mx-auto max-w-xl py-16 text-center">
            <p className="text-2xl font-semibold">Ask once. Three AIs debate it.</p>
            <p className="mt-3 text-[var(--muted)]">
              Claude, ChatGPT and Gemini each answer on their own, read each other&apos;s answers and argue it out.
              Then a moderator writes the one answer they land on.
            </p>
            {readyCount < 3 && (
              <p className="mt-4 text-sm text-amber-600 dark:text-amber-400">
                {readyCount === 0
                  ? "No API keys are set yet, so nobody can answer."
                  : `Only ${readyCount} of 3 models have an API key. The others will sit out.`}
              </p>
            )}
          </div>
        )}
        <div className="flex flex-col gap-10">
          {thread.map((d) => (
            <DebateView key={d.id} debate={d} />
          ))}
        </div>
        <div ref={endRef} />
      </main>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask();
        }}
        className="sticky bottom-0 -mx-4 border-t border-[var(--line)] bg-[var(--bg)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void ask();
            }
          }}
          rows={2}
          maxLength={8000}
          placeholder={thread.length ? "Ask a follow-up…" : "Ask anything…"}
          aria-label="Your question"
          className="w-full resize-none rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2.5 outline-none focus:border-[var(--moderator)]"
        />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <fieldset className="flex items-center gap-2 text-sm" disabled={live}>
            <legend className="sr-only">Rebuttal rounds</legend>
            <span className="text-[var(--muted)]">Rebuttal rounds</span>
            <div className="flex overflow-hidden rounded-lg border border-[var(--line)]">
              {Array.from({ length: MAX_REBUTTALS + 1 }, (_, n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={rebuttals === n}
                  onClick={() => setRebuttals(n)}
                  className="px-3 py-1 aria-pressed:bg-[var(--ink)] aria-pressed:text-[var(--bg)]"
                >
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="ml-auto">
            {live ? (
              <button type="button" onClick={() => abortRef.current?.abort()} className="rounded-lg border border-[var(--line)] px-4 py-2 font-medium">
                Stop
              </button>
            ) : (
              <button disabled={!question.trim() || readyCount === 0} className="rounded-lg bg-[var(--ink)] px-4 py-2 font-medium text-[var(--bg)] disabled:opacity-40">
                Start debate
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}

function DebateView({ debate }: { debate: Debate }) {
  return (
    <article className="flex flex-col gap-5">
      <div className="ml-auto max-w-2xl rounded-2xl bg-[var(--ink)] px-4 py-2.5 whitespace-pre-wrap text-[var(--bg)]">{debate.question}</div>
      {debate.state === "live" && debate.rounds.length === 0 && <p className="text-sm text-[var(--muted)]">Gathering the panel…</p>}
      {debate.rounds.map((r) =>
        r.turns.some((t) => t.speaker === "moderator") ? (
          <section key={r.round} aria-label={r.label}>
            {r.turns.map((t) => (
              <TurnCard key={t.speaker} turn={t} wide />
            ))}
          </section>
        ) : (
          <details key={r.round} open className="group">
            <summary className="mb-3 cursor-pointer list-none text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">
              <span className="mr-1 inline-block transition-transform group-open:rotate-90">›</span>
              {r.label}
            </summary>
            <div className="grid gap-3 md:grid-cols-3">
              {r.turns.map((t) => (
                <TurnCard key={t.speaker} turn={t} />
              ))}
            </div>
          </details>
        ),
      )}
      {debate.note && (
        <p role="status" className={debate.state === "failed" ? "text-sm text-red-500" : "text-sm text-[var(--muted)]"}>
          {debate.note}
        </p>
      )}
    </article>
  );
}

function TurnCard({ turn, wide }: { turn: Turn; wide?: boolean }) {
  return (
    <div
      className={`min-w-0 rounded-xl border bg-[var(--panel)] p-4 ${wide ? "border-2" : "border-[var(--line)]"}`}
      style={{ borderTop: `3px solid ${COLOR[turn.speaker]}`, ...(wide ? { borderColor: COLOR[turn.speaker] } : {}) }}
    >
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold" style={{ color: COLOR[turn.speaker] }}>
        {turn.name}
        {turn.state === "live" && <span className="size-1.5 animate-pulse rounded-full" style={{ background: COLOR[turn.speaker] }} aria-label="typing" />}
      </div>
      {turn.state === "failed" ? (
        <p className="text-sm text-red-500">{turn.error}</p>
      ) : turn.text ? (
        <div className={`prose-ai ${wide ? "text-[15px]" : "text-sm"}`}>
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{turn.text}</ReactMarkdown>
        </div>
      ) : (
        <p className="text-sm text-[var(--muted)]">Thinking…</p>
      )}
    </div>
  );
}
