"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button, Panel, cn, useToast } from "@/components/ui";

interface Appeal { dayKey: string; questionId: string; normalizedText: string; sampleRaw: string; count: number; prompt: string }
interface Answer { id: string; canonical: string; aliases: string[]; seedPopularity: number }
interface Question { id: string; prompt: string; category: string; difficulty: string; answers: Answer[] }
interface Today { id: string; prompt: string; distribution: { canonical: string; count: number }[] }

async function call<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

export function AdminClient() {
  const [tab, setTab] = useState<"appeals" | "today" | "questions">("appeals");
  return (
    <main className="space-y-3 p-3 pb-10">
      <div className="flex items-center justify-between">
        <h1 className="font-pixel text-[22px] text-gold-300">Admin</h1>
        <Link className="text-[13px] text-gold-300 underline" href="/hub">Back to game</Link>
      </div>
      <div role="tablist" className="flex gap-1.5">
        {(["appeals", "today", "questions"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("btn-pixel px-3 py-1.5 text-[12px] capitalize", tab === t ? "bg-gold-400 text-ink" : "bg-night-700 text-white")}>
            {t === "appeals" ? "Pending appeals" : t === "today" ? "Today live" : "Questions"}
          </button>
        ))}
      </div>
      {tab === "appeals" && <Appeals />}
      {tab === "today" && <TodayLive />}
      {tab === "questions" && <Questions />}
    </main>
  );
}

function Appeals() {
  const toast = useToast();
  const [rows, setRows] = useState<Appeal[] | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer[]>>({});
  const load = useCallback(() => call<Appeal[]>("/api/admin/appeals").then(setRows).catch((e: Error) => toast(e.message, "error")), [toast]);
  useEffect(() => {
    void load();
  }, [load]);
  async function act(a: Appeal, action: "approve" | "reject", canonical?: string, aliasOf?: string | null) {
    try {
      const r = await call<{ rescored?: number }>("/api/admin/appeals", { action, dayKey: a.dayKey, questionId: a.questionId, normalizedText: a.normalizedText, canonical, aliasOf });
      toast(action === "approve" ? `Approved — ${r.rescored ?? 0} submissions re-scored` : "Rejected", "success");
      void load();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }
  async function loadAnswers(qid: string) {
    if (answers[qid]) return;
    const qs = await call<Question[]>(`/api/admin/questions?q=${encodeURIComponent(qid)}`);
    setAnswers((m) => ({ ...m, [qid]: qs.find((q) => q.id === qid)?.answers ?? [] }));
  }
  if (!rows) return <p>Loading…</p>;
  if (!rows.length) return <Panel><p>No pending appeals. 🎉</p></Panel>;
  return (
    <div className="space-y-2">
      <p className="text-[13px] text-[#c9c3b6]">The most common wrong answers players typed. Approving adds the answer and re-scores everyone who typed it (points, XP and a gear drop).</p>
      {rows.map((a) => (
        <Panel key={`${a.dayKey}-${a.questionId}-${a.normalizedText}`} variant="stone">
          <p className="text-[12px] text-[#c9c3b6]">{a.dayKey} · {a.questionId} · ×{a.count}</p>
          <p className="text-[14px]">{a.prompt}</p>
          <p className="mt-1 font-pixel text-[18px] text-gold-300">“{a.sampleRaw}”</p>
          <form
            className="mt-2 flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const aliasOf = String(f.get("aliasOf") ?? "");
              void act(a, "approve", String(f.get("canonical")), aliasOf || null);
            }}
          >
            <input className="input-pixel !w-auto flex-1 !py-1.5" name="canonical" defaultValue={a.sampleRaw} aria-label="Answer text" />
            <select name="aliasOf" className="input-pixel !w-auto !py-1.5" onFocus={() => loadAnswers(a.questionId)} aria-label="Add as alias of">
              <option value="">as a new answer</option>
              {(answers[a.questionId] ?? []).map((x) => <option key={x.id} value={x.id}>alias of {x.canonical}</option>)}
            </select>
            <Button type="submit" size="sm" variant="green">Approve</Button>
            <Button size="sm" variant="red" onClick={() => act(a, "reject")}>Reject</Button>
          </form>
        </Panel>
      ))}
    </div>
  );
}

function TodayLive() {
  const [rows, setRows] = useState<Today[] | null>(null);
  useEffect(() => {
    call<Today[]>("/api/admin/today").then(setRows);
  }, []);
  if (!rows) return <p>Loading…</p>;
  return (
    <div className="space-y-2">
      {rows.map((q) => {
        const total = q.distribution.reduce((a, d) => a + d.count, 0);
        return (
          <Panel key={q.id} variant="stone">
            <p className="text-[12px] text-[#c9c3b6]">{q.id} · {total} correct so far</p>
            <p className="text-[15px] font-bold">{q.prompt}</p>
            <ul className="mt-1 text-[13px]">
              {q.distribution.slice(0, 15).map((d) => <li key={d.canonical}>{d.count} × {d.canonical} ({total ? Math.round((d.count / total) * 100) : 0}%)</li>)}
              {q.distribution.length === 0 && <li>No answers yet.</li>}
            </ul>
          </Panel>
        );
      })}
    </div>
  );
}

function Questions() {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Question[]>([]);
  const search = useCallback(async (term: string) => setRows(await call<Question[]>(`/api/admin/questions?q=${encodeURIComponent(term)}`)), []);
  useEffect(() => {
    const t = setTimeout(() => void search(q), 300);
    return () => clearTimeout(t);
  }, [q, search]);
  async function saveAliases(a: Answer, text: string) {
    try {
      await call("/api/admin/answers", { action: "update", answerId: a.id, aliases: text.split(";").map((s) => s.trim()).filter(Boolean) });
      toast("Saved", "success");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }
  async function addAnswer(qid: string, canonical: string) {
    try {
      await call("/api/admin/answers", { action: "add", questionId: qid, canonical, aliases: [] });
      toast("Answer added", "success");
      void search(q);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }
  return (
    <div className="space-y-2">
      <input className="input-pixel" placeholder="Search prompt or id…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search questions" />
      {rows.map((question) => (
        <Panel key={question.id} variant="stone">
          <p className="text-[12px] text-[#c9c3b6]">{question.id} · {question.category} · {question.difficulty} · {question.answers.length} answers</p>
          <p className="text-[15px] font-bold">{question.prompt}</p>
          <details className="mt-1">
            <summary className="cursor-pointer text-[13px] text-gold-300">Edit answers</summary>
            <ul className="mt-2 space-y-1">
              {question.answers.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-1 text-[13px]">
                  <span className="w-40 truncate">{a.canonical} <span className="text-[#c9c3b6]">{(a.seedPopularity * 100).toFixed(1)}%</span></span>
                  <input className="input-pixel !w-auto flex-1 !py-1 !text-[13px]" defaultValue={a.aliases.join("; ")} aria-label={`Aliases for ${a.canonical}`} onBlur={(e) => e.target.value !== a.aliases.join("; ") && saveAliases(a, e.target.value)} />
                </li>
              ))}
            </ul>
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get("c") ?? "").trim(); if (v) void addAnswer(question.id, v); e.currentTarget.reset(); }}>
              <input name="c" className="input-pixel flex-1 !py-1.5" placeholder="New valid answer" aria-label="New valid answer" />
              <Button type="submit" size="sm">Add</Button>
            </form>
          </details>
        </Panel>
      ))}
    </div>
  );
}
