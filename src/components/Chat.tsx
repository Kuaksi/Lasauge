"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  MAX_REBUTTALS,
  NOTES_MARKER,
  PROVIDER_INFO,
  type AskEvent,
  type PastTurn,
  type ProviderId,
  type ProviderStatus,
  type Settings,
  type Source,
  type SpeakerId,
} from "@/lib/protocol";
import { PANEL_HEX, PANEL_LOOKS } from "./looks";
import { Body, Face, Working } from "./Character";
import { LASAUGE_LOOK } from "./pixel";

type Turn = { speaker: SpeakerId; name: string; text: string; state: "live" | "done" | "failed"; error?: string };
type Round = { round: number; label: string; turns: Turn[] };
type Exchange = {
  id: string;
  question: string;
  status: string;
  sources: Source[];
  research: string;
  reply?: string;
  images?: { url: string; caption: string }[];
  change?: { changed: string[]; before: Settings; undone?: boolean };
  code?: { prUrl: string; title: string; files: string[] };
  rounds: Round[];
  state: "live" | "done" | "stopped" | "failed";
  note?: string;
};

const STORE = "lasauge-chat-v1";

function finalTurn(x: Exchange): Turn | undefined {
  return x.rounds.at(-1)?.turns.find((t) => t.speaker === "final");
}

function split(text: string): { answer: string; notes: string } {
  const i = text.indexOf(NOTES_MARKER);
  if (i >= 0) return { answer: text.slice(0, i).trim(), notes: text.slice(i + NOTES_MARKER.length).trim() };
  // Hide the start of a marker that is still arriving.
  for (let k = Math.min(NOTES_MARKER.length - 1, text.length); k > 0; k--) {
    if (NOTES_MARKER.startsWith(text.slice(-k))) return { answer: text.slice(0, -k).trimEnd(), notes: "" };
  }
  return { answer: text, notes: "" };
}

function apply(x: Exchange, e: AskEvent): Exchange {
  const rounds = x.rounds.map((r) => ({ ...r, turns: r.turns.slice() }));
  const at = (round: number, speaker: SpeakerId) => {
    const r = rounds.find((y) => y.round === round);
    const i = r?.turns.findIndex((t) => t.speaker === speaker) ?? -1;
    return r && i >= 0 ? { r, i } : null;
  };
  const patch = (round: number, speaker: SpeakerId, fn: (t: Turn) => Turn) => {
    const p = at(round, speaker);
    if (p) p.r.turns[p.i] = fn(p.r.turns[p.i]);
  };
  switch (e.type) {
    case "status":
      return { ...x, status: e.text };
    case "sources":
      return { ...x, sources: e.sources, research: e.notes };
    case "round":
      rounds.push({ round: e.round, label: e.label, turns: [] });
      return { ...x, rounds };
    case "start":
      rounds.find((r) => r.round === e.round)?.turns.push({ speaker: e.speaker, name: e.name, text: "", state: "live" });
      return { ...x, rounds };
    case "delta":
      patch(e.round, e.speaker, (t) => ({ ...t, text: t.text + e.text }));
      return { ...x, rounds };
    case "end":
      patch(e.round, e.speaker, (t) => ({ ...t, state: "done" }));
      return { ...x, rounds };
    case "fail":
      patch(e.round, e.speaker, (t) => ({ ...t, state: "failed", error: e.message }));
      return { ...x, rounds };
    case "reply":
      return { ...x, reply: e.text };
    case "image":
      return { ...x, images: [...(x.images ?? []), { url: e.url, caption: e.caption }] };
    case "settings":
      return { ...x, change: { changed: e.changed, before: e.before } };
    case "code":
      return { ...x, code: { prUrl: e.prUrl, title: e.title, files: e.files } };
    case "done":
      return { ...x, rounds, state: x.state === "live" ? "done" : x.state };
    case "abort":
      return { ...x, rounds, state: "failed", note: e.message };
  }
}

function load(): Exchange[] {
  try {
    const raw = localStorage.getItem(STORE);
    const list = raw ? (JSON.parse(raw) as Exchange[]) : [];
    return Array.isArray(list) ? list.filter((x) => x.state !== "live") : [];
  } catch {
    return [];
  }
}

type Props = { name: string; rebuttals: number; webSearch: boolean; panel: ProviderStatus[]; art: Settings["art"]; defaultPassword?: boolean };

export default function Chat({ name, rebuttals: defaultRebuttals, webSearch: defaultWeb, panel, art, defaultPassword }: Props) {
  const router = useRouter();
  const [chat, setChat] = useState<Exchange[]>([]);
  const [question, setQuestion] = useState("");
  const [rebuttals, setRebuttals] = useState(defaultRebuttals);
  const [web, setWeb] = useState(defaultWeb);
  const [loaded, setLoaded] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const live = chat.some((x) => x.state === "live");
  const ready = panel.filter((p) => p.enabled && p.hasKey);

  useEffect(() => {
    // Restore the last chat from this browser (a convenience only).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChat(load());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded || live) return;
    try {
      localStorage.setItem(STORE, JSON.stringify(chat.slice(-12)));
    } catch {
      // Storage full or blocked: the chat just won't survive a reload.
    }
  }, [chat, loaded, live]);

  const progress = `${chat.length}:${chat.at(-1)?.rounds.length ?? 0}:${chat.at(-1)?.state}`;
  useEffect(() => {
    if (chat.length) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [progress, chat.length]);

  function update(id: string, fn: (x: Exchange) => Exchange) {
    setChat((c) => c.map((x) => (x.id === id ? fn(x) : x)));
  }

  async function ask() {
    const q = question.trim();
    if (!q || live) return;
    const history: PastTurn[] = chat
      .map((x) => ({ question: x.question, answer: split(finalTurn(x)?.state === "done" ? finalTurn(x)!.text : "").answer }))
      .filter((t) => t.answer);
    const id = crypto.randomUUID();
    setChat((c) => [...c, { id, question: q, status: "Getting ready…", sources: [], research: "", rounds: [], state: "live" }]);
    setQuestion("");
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, rebuttals, webSearch: web, history }),
        signal: ac.signal,
      });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      if (!res.ok || !res.body) {
        const msg = (await res.json().catch(() => null))?.error ?? `The server answered ${res.status}.`;
        update(id, (x) => ({ ...x, state: "failed", note: msg }));
        return;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      let edited = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        const events = lines.filter(Boolean).map((l) => JSON.parse(l) as AskEvent);
        if (events.some((e) => e.type === "settings" || e.type === "image")) edited = true;
        if (events.length) update(id, (x) => events.reduce(apply, x));
      }
      // Lasauge changed itself: reload its name, art and settings from the server.
      if (edited) router.refresh();
      update(id, (x) => (x.state === "live" ? { ...x, state: "failed", note: "The connection closed before the answer finished." } : x));
    } catch {
      update(id, (x) =>
        x.state === "live"
          ? ac.signal.aborted
            ? { ...x, state: "stopped", note: "You stopped this one." }
            : { ...x, state: "failed", note: "Lost the connection to the server." }
          : x,
      );
    } finally {
      abortRef.current = null;
    }
  }

  async function undo(id: string, before: Settings) {
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(before),
    }).catch(() => null);
    if (res?.ok) {
      update(id, (x) => (x.change ? { ...x, change: { ...x.change, undone: true } } : x));
      router.refresh();
    }
  }

  async function logout() {
    await fetch("/api/login", { method: "DELETE" }).catch(() => null);
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-4xl flex-col">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b-[3px] border-[var(--line)] bg-[var(--bg-deep)] px-4 py-2">
        <Face art={art} k="lasauge" look={LASAUGE_LOOK} size={34} />
        <h1 className="font-pixel min-w-0 truncate text-lg font-bold text-[var(--gold)] sm:text-xl">{name}</h1>
        <nav className="ml-auto flex items-center gap-1.5 text-xs whitespace-nowrap sm:gap-2 sm:text-sm">
          {chat.length > 0 && (
            <button disabled={live} onClick={() => setChat([])} className="px-btn px-btn-plain px-2.5 py-1">
              New<span className="hidden sm:inline"> chat</span>
            </button>
          )}
          <Link href="/settings" className="px-btn px-btn-plain px-2.5 py-1">
            Settings
          </Link>
          <button onClick={logout} className="px-btn px-btn-plain px-2.5 py-1">
            Log out
          </button>
        </nav>
      </header>
      {defaultPassword && (
        <p className="border-b-[3px] border-[var(--line)] bg-[var(--panel-2)] px-4 py-2 text-sm text-[var(--gold)]">
          You&apos;re still using the default password <b>123</b>.{" "}
          <Link href="/settings#password" className="underline">
            Change it in Settings
          </Link>
        </p>
      )}

      <main className="flex-1 px-4 py-6">
        {chat.length === 0 && (
          <div className="mx-auto flex max-w-lg flex-col items-center py-8 text-center">
            <Body art={art} k="lasauge" look={LASAUGE_LOOK} size={150} className="bob" title={name} />
            <p className="font-pixel mt-4 text-2xl">Hi! I&apos;m {name}.</p>
            <p className="mt-2 text-[var(--muted)]">
              Ask me anything. My team of AIs answers it, argues it out, and I bring you the best answer.
            </p>
            <Lineup panel={panel} art={art} />
            {ready.length === 0 && (
              <p className="mt-3 text-sm text-[var(--gold)]">
                Nobody on the team has an API key yet. Add keys in Vercel, then check <Link className="underline" href="/settings">Settings</Link>.
              </p>
            )}
          </div>
        )}
        <div className="flex flex-col gap-8">
          {chat.map((x) => (
            <ExchangeView key={x.id} x={x} name={name} art={art} onUndo={(before) => undo(x.id, before)} />
          ))}
        </div>
        <div ref={endRef} />
      </main>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask();
        }}
        className="sticky bottom-0 border-t-[3px] border-[var(--line)] bg-[var(--bg-deep)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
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
          placeholder={chat.length ? `Ask ${name} a follow-up…` : `Ask ${name} anything…`}
          aria-label="Your question"
          className="px-input w-full resize-none px-3 py-2"
        />
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <button
            type="button"
            disabled={live}
            aria-pressed={web}
            onClick={() => setWeb((w) => !w)}
            className={`px-btn px-2.5 py-1 ${web ? "px-btn-green" : "px-btn-plain"}`}
          >
            🌐 Web {web ? "on" : "off"}
          </button>
          <fieldset className="flex items-center gap-2" disabled={live}>
            <legend className="sr-only">Debate rounds</legend>
            <span className="font-pixel text-[var(--muted)]">Debate</span>
            <div className="flex gap-1">
              {Array.from({ length: MAX_REBUTTALS + 1 }, (_, n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={rebuttals === n}
                  onClick={() => setRebuttals(n)}
                  className={`px-btn min-w-8 px-2 py-1 ${rebuttals === n ? "px-btn-gold" : "px-btn-plain"}`}
                  title={n === 0 ? "No debate: answers are combined straight away" : `${n} round${n > 1 ? "s" : ""} of debate`}
                >
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="ml-auto">
            {live ? (
              <button type="button" onClick={() => abortRef.current?.abort()} className="px-btn px-btn-plain px-4 py-1.5">
                Stop
              </button>
            ) : (
              <button disabled={!question.trim() || ready.length === 0} className="px-btn px-btn-gold px-5 py-1.5 text-base font-bold">
                Ask
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}

function Lineup({ panel, art }: { panel: ProviderStatus[]; art: Settings["art"] }) {
  return (
    <ul className="mt-6 flex flex-wrap justify-center gap-3" aria-label="The team">
      {panel.map((p) => {
        const on = p.enabled && p.hasKey;
        return (
          <li key={p.id} className="flex w-16 flex-col items-center" style={{ opacity: on ? 1 : 0.35 }} title={on ? p.model : !p.hasKey ? `Needs ${p.keyVar}` : "Turned off in Settings"}>
            <Body art={art} k={p.id} look={PANEL_LOOKS[p.id]} size={52} />
            <span className="font-pixel mt-1 text-xs">{p.name}</span>
            {!on && <span className="text-[10px] text-[var(--muted)]">{p.hasKey ? "off" : "no key"}</span>}
          </li>
        );
      })}
    </ul>
  );
}

function ExchangeView({ x, name, art, onUndo }: { x: Exchange; name: string; art: Settings["art"]; onUndo: (before: Settings) => void }) {
  const final = finalTurn(x);
  const { answer, notes } = split(final?.text ?? "");
  const working = x.state === "live" && !answer && !x.reply;
  const panelRounds = x.rounds.filter((r) => !r.turns.some((t) => t.speaker === "final"));
  const lastPanel = panelRounds.at(-1);

  return (
    <article className="flex flex-col gap-4">
      <div className="bubble bubble-me ml-auto max-w-[85%] px-4 py-2 whitespace-pre-wrap">{x.question}</div>

      <div className="flex items-start gap-3">
        <div className="shrink-0 pt-1">
          <Face art={art} k="lasauge" look={LASAUGE_LOOK} size={40} title={name} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-pixel mb-1 text-sm text-[var(--gold)]">{name}</p>

          {working && (
            <div className="px-panel flex flex-col items-center gap-2 p-4 sm:flex-row sm:items-center sm:gap-5">
              <Working art={art} look={LASAUGE_LOOK} size={210} label={`${name} is working on it`} />
              <div className="min-w-0 text-center sm:text-left">
                <p className="font-pixel text-lg" aria-live="polite">{x.status}</p>
                {lastPanel && (
                  <ul className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                    {lastPanel.turns.map((t) =>
                      t.speaker === "final" ? null : (
                        <li key={t.speaker} className="flex flex-col items-center" title={t.state === "failed" ? t.error : t.name}>
                          <span className={t.state === "live" ? "bob" : ""}>
                            <Face art={art} k={t.speaker as ProviderId} look={PANEL_LOOKS[t.speaker as ProviderId]} size={30} />
                          </span>
                          <span className="text-xs">{t.state === "live" ? "…" : t.state === "done" ? "✓" : "✗"}</span>
                        </li>
                      ),
                    )}
                  </ul>
                )}
              </div>
            </div>
          )}

          {(x.reply || x.images?.length || x.change || x.code) && (
            <div className="bubble flex flex-col gap-3 px-4 py-3">
              {x.reply && (
                <div className="prose-ai">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{x.reply}</ReactMarkdown>
                </div>
              )}
              {x.images?.map((img) => (
                <figure key={img.url}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt={img.caption} className="max-h-[480px] w-auto max-w-full rounded-md border-[3px] border-[var(--line)]" />
                  <figcaption className="mt-1 text-xs opacity-70">{img.caption}</figcaption>
                </figure>
              ))}
              {x.change && (
                <div className="flex flex-wrap items-center gap-2 rounded-md bg-black/5 px-3 py-2 text-sm">
                  <span>⚙️ Changed: {x.change.changed.join(", ")}</span>
                  {x.change.undone ? (
                    <span className="ml-auto opacity-70">Undone</span>
                  ) : (
                    <button onClick={() => onUndo(x.change!.before)} className="px-btn px-btn-plain ml-auto px-2 py-0.5 text-xs">
                      Undo
                    </button>
                  )}
                </div>
              )}
              {x.code && (
                <div className="rounded-md bg-black/5 px-3 py-2 text-sm">
                  <p>
                    🛠{" "}
                    <a href={x.code.prUrl} target="_blank" rel="noreferrer noopener" className="font-semibold underline">
                      {x.code.title}
                    </a>
                  </p>
                  <p className="mt-1 text-xs opacity-70">Changed: {x.code.files.join(", ")}</p>
                </div>
              )}
            </div>
          )}

          {answer && (
            <div className="bubble px-4 py-3">
              <div className="prose-ai">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{answer}</ReactMarkdown>
              </div>
              {x.sources.length > 0 && (
                <ol className="mt-3 border-t-2 border-dashed border-black/15 pt-2 text-sm">
                  {x.sources.map((s) => (
                    <li key={s.n} className="truncate">
                      [{s.n}]{" "}
                      <a href={s.url} target="_blank" rel="noreferrer noopener" className="underline">
                        {s.title}
                      </a>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}

          {final?.state === "failed" && <p className="mt-2 text-sm text-red-300">{final.error}</p>}
          {x.note && <p className={`mt-2 text-sm ${x.state === "failed" ? "text-red-300" : "text-[var(--muted)]"}`}>{x.note}</p>}

          {(panelRounds.length > 0 || x.research) && (
            <details className="mt-3">
              <summary className="font-pixel cursor-pointer text-sm text-[var(--muted)] hover:text-[var(--ink)]">
                Behind the scenes · {panelRounds[0]?.turns.length ?? 0} AIs · {Math.max(panelRounds.length - 1, 0)} debate round{panelRounds.length === 2 ? "" : "s"}
                {x.sources.length ? ` · ${x.sources.length} sources` : ""}
              </summary>
              <div className="mt-3 flex flex-col gap-4">
                {notes && (
                  <div className="px-panel p-3 text-sm">
                    <p className="font-pixel mb-1 text-[var(--gold)]">How the team saw it</p>
                    <div className="prose-ai">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{notes}</ReactMarkdown>
                    </div>
                  </div>
                )}
                {x.research && (
                  <div className="px-panel p-3 text-sm">
                    <p className="font-pixel mb-1 text-[var(--gold)]">Web research</p>
                    <div className="prose-ai">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{x.research}</ReactMarkdown>
                    </div>
                  </div>
                )}
                {panelRounds.map((r) => (
                  <section key={r.round}>
                    <p className="font-pixel mb-2 text-xs tracking-wide text-[var(--muted)] uppercase">{r.label}</p>
                    <div className="grid gap-3 md:grid-cols-2">
                      {r.turns.map((t) => (
                        <PanelCard key={t.speaker} t={t} art={art} />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </details>
          )}
        </div>
      </div>
    </article>
  );
}

function PanelCard({ t, art }: { t: Turn; art: Settings["art"] }) {
  const id = t.speaker as ProviderId;
  return (
    <div className="px-panel min-w-0 p-3" style={{ borderTopColor: PANEL_HEX[id], borderTopWidth: 5 }}>
      <div className="mb-2 flex items-center gap-2">
        <Face art={art} k={id} look={PANEL_LOOKS[id]} size={26} />
        <span className="font-pixel text-sm" style={{ color: PANEL_HEX[id] }}>
          {PROVIDER_INFO[id]?.name ?? t.name}
        </span>
        {t.state === "live" && <span className="text-xs text-[var(--muted)]">typing…</span>}
      </div>
      {t.state === "failed" ? (
        <p className="text-sm text-red-300">{t.error}</p>
      ) : (
        <div className="prose-ai text-sm">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{t.text || "…"}</ReactMarkdown>
        </div>
      )}
    </div>
  );
}
