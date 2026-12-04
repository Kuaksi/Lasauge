"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useGame } from "@/components/game/GameContext";
import { Button, Panel, cn, useToast } from "@/components/ui";
import type { Appearance } from "@/lib/character/appearance";
import { CLASSES, type ClassId } from "@/lib/character/classes";
import { ARENA } from "@/lib/arena/config";
import { TIER_DEFS } from "@/lib/game/config";
import { play } from "@/lib/client/sfx";
import { StrikeScene } from "@/components/game/RaidStrikeScene";
import { STRIKE_DAMAGE } from "@/lib/raid/config";
import type { Tier } from "@/lib/game/config";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";

interface Look { appearance: Appearance; cls: ClassId; gear: EquippedTiers }
interface DuelAnswerView { index: number; raw?: string | null; answer?: string | null; tier?: string | null; ms?: number }
interface DuelState {
  id: string;
  side: "challenger" | "opponent";
  status: string;
  accepted: boolean;
  expiresAt: string;
  winner: "me" | "foe" | null;
  ratingDelta: number | null;
  foe: { id: string; name: string } & Look;
  rounds?: number;
  myAnswers?: DuelAnswerView[];
  theirAnswers?: DuelAnswerView[];
  prompts?: (string | null)[];
}
interface Resolved { winnerId: string | null; ratingDelta: number }

const tierColor = (t?: string | null) => TIER_DEFS.find((d) => d.id === t)?.color ?? "#6f6a78";
const tierLabel = (t?: string | null) => TIER_DEFS.find((d) => d.id === t)?.label ?? "—";

export function DuelClient({ duelId }: { duelId: string }) {
  const { hero, refresh } = useGame();
  const toast = useToast();
  const [state, setState] = useState<DuelState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"menu" | "trivia">("menu");

  const load = useCallback(async () => {
    const r = await fetch(`/api/arena/duel/${duelId}`);
    const d = await r.json();
    if (!r.ok) return setError(d.error ?? "Could not load the duel.");
    setState(d as DuelState);
  }, [duelId]);
  useEffect(() => {
    let alive = true;
    void fetch(`/api/arena/duel/${duelId}`).then(async (r) => {
      const d = await r.json();
      if (!alive) return;
      if (!r.ok) setError(d.error ?? "Could not load the duel.");
      else setState(d as DuelState);
    });
    return () => {
      alive = false;
    };
  }, [duelId]);

  async function respond(accept: boolean) {
    const r = await fetch(`/api/arena/duel/${duelId}/respond`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accept }) });
    const d = await r.json();
    if (!r.ok) return toast(d.error ?? "Could not answer.", "error");
    void refresh();
    void load();
  }

  const onResolved = (res: Resolved | null) => {
    if (res) play(res.winnerId === hero.id ? "levelUp" : "click");
    void refresh();
    void load();
    setView("menu");
  };

  if (error) return <p className="p-6 text-center">{error} <Link href="/arena" className="underline">Back to the arena</Link></p>;
  if (!state) return <p className="p-6 text-center font-pixel">Loading duel…</p>;

  if (view === "trivia") return <TriviaRun duelId={duelId} foe={state.foe} onDone={onResolved} />;

  const needAccept = state.side === "opponent" && !state.accepted && state.status === "open";
  const myDone = (state.myAnswers?.length ?? 0) >= (state.rounds ?? ARENA.triviaQuestions);

  return (
    <div className="space-y-4 px-3 pb-8 pt-3 lg:px-0">
      <p><Link href="/arena" className="font-pixel text-[13px] text-[#8fd3ff] underline">← Arena</Link></p>
      <Panel title="🧠 Trivia Duel" className="mt-8 text-center">
        <p className="font-pixel text-[18px]">{hero.name} <span className="text-[#ff8f8f]">vs</span> {state.foe.name}</p>
        <p className="text-[12px] text-[#9aa3b5]">{CLASSES[hero.cls].icon} {CLASSES[hero.cls].name} vs {CLASSES[state.foe.cls].icon} {CLASSES[state.foe.cls].name}</p>
        {state.status === "done" && (
          <div className="pop-in mt-3">
            <p className={cn("font-pixel text-[34px] [text-shadow:3px_3px_0_#1d2224]", state.winner === "me" ? "text-gold-300" : state.winner === "foe" ? "text-[#ff6b6b]" : "text-white")}>{state.winner === "me" ? "YOU WIN!" : state.winner === "foe" ? "DEFEAT" : "DRAW"}</p>
            {state.ratingDelta ? <p className="font-pixel text-[14px]">{state.winner === "me" ? "+" : "−"}{state.ratingDelta} rating</p> : null}
          </div>
        )}
        {(state.status === "expired" || state.status === "declined") && <p className="mt-2 font-pixel text-[15px] text-[#c9c3b6]">This challenge was {state.status}.</p>}
      </Panel>

      {needAccept && (
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" variant="green" onClick={() => respond(true)}>Accept</Button>
          <Button size="lg" variant="dark" onClick={() => respond(false)}>Decline</Button>
        </div>
      )}

      {!needAccept && (
        <Panel title="Rounds" className="mt-8">
          {!myDone && state.status === "open" ? (
            <div className="text-center">
              <p className="mb-2 text-[14px]">{state.rounds} questions, {ARENA.triviaSeconds} seconds each. Give the rarest correct answer you can!</p>
              <Button size="lg" onClick={() => setView("trivia")}>{(state.myAnswers?.length ?? 0) > 0 ? "Continue" : "Start"}</Button>
            </div>
          ) : (
            <table className="w-full text-[12px]">
              <thead><tr className="text-[#9aa3b5]"><th className="text-left">#</th><th className="text-left">You</th><th className="text-left">{state.foe.name}</th></tr></thead>
              <tbody>
                {Array.from({ length: state.rounds ?? ARENA.triviaQuestions }, (_, i) => {
                  const a = state.myAnswers?.find((x) => x.index === i), b = state.theirAnswers?.find((x) => x.index === i);
                  return (
                    <tr key={i} className="border-t border-[#3a3448] align-top">
                      <td className="py-1 pr-1 font-pixel">{i + 1}</td>
                      <td className="py-1 pr-1"><p className="text-[11px] text-[#9aa3b5]">{state.prompts?.[i]}</p><AnswerCell a={a} /></td>
                      <td className="py-1"><AnswerCell a={b} hidden={b !== undefined && b.ms === undefined} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {myDone && state.status === "open" && <p className="mt-2 text-center text-[13px] text-[#c9c3b6]">Waiting for {state.foe.name} to play…</p>}
        </Panel>
      )}
    </div>
  );
}

function AnswerCell({ a, hidden }: { a?: DuelAnswerView; hidden?: boolean }) {
  if (!a) return <span className="text-[#6f6a78]">…</span>;
  if (hidden) return <span className="text-[#9aa3b5]">answered ✓</span>;
  return (
    <span className="flex flex-wrap items-center gap-1">
      <b>{a.answer ?? a.raw ?? "—"}</b>
      <span className="border border-black px-1 font-pixel text-[10px] text-[#1d2224]" style={{ background: tierColor(a.tier) }}>{a.tier ? tierLabel(a.tier) : "miss"}</span>
      {a.tier && a.ms !== undefined && <span className="text-[10px] text-[#9aa3b5]">{(a.ms / 1000).toFixed(1)}s</span>}
    </span>
  );
}

// ───────────── Trivia Duel questions ─────────────

function TriviaRun({ duelId, foe, onDone }: { duelId: string; foe: DuelState["foe"]; onDone: (res: Resolved | null) => void }) {
  const { hero } = useGame();
  const [q, setQ] = useState<{ index: number; rounds: number; prompt: string; grade?: number | null; msLeft: number; timerMs: number; at: number } | null>(null);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [last, setLast] = useState<{ answer: string | null; tier: string | null } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const sending = useRef(false);

  const next = useCallback(async () => {
    setLast(null);
    setMsg(null);
    setText("");
    const r = await fetch(`/api/arena/duel/${duelId}/trivia/next`, { method: "POST" });
    const d = await r.json();
    if (!r.ok) return setMsg(d.error ?? "Could not load the question.");
    if (d.done) return onDone(d.resolved ?? null);
    setQ({ ...d, at: Date.now() });
  }, [duelId, onDone]);

  useEffect(() => {
    let alive = true;
    void fetch(`/api/arena/duel/${duelId}/trivia/next`, { method: "POST" }).then(async (r) => {
      const d = await r.json();
      if (!alive) return;
      if (!r.ok) setMsg(d.error ?? "Could not load the question.");
      else if (d.done) onDone(d.resolved ?? null);
      else setQ({ ...d, at: Date.now() });
    });
    const iv = setInterval(() => setNow(Date.now()), 250);
    return () => {
      alive = false;
      clearInterval(iv);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duelId]);

  const left = q ? Math.max(0, q.msLeft - (now - q.at)) : 0;
  const submit = useCallback(
    async (giveUp = false) => {
      if (!q || sending.current || last) return;
      sending.current = true;
      const r = await fetch(`/api/arena/duel/${duelId}/trivia/answer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ index: q.index, text, giveUp }) });
      const d = await r.json();
      sending.current = false;
      if (!r.ok) return setMsg(d.error ?? "Could not submit.");
      if (d.retry) {
        setMsg(d.message);
        setText("");
        return;
      }
      play(d.answer.tier ? "click" : "hit");
      setLast({ answer: d.answer.answer, tier: d.answer.tier });
      if (d.resolved) setTimeout(() => onDone(d.resolved), 1200);
    },
    [q, duelId, text, last, onDone],
  );
  useEffect(() => {
    if (!q || last) return;
    const t = setTimeout(() => void submit(true), Math.max(0, q.msLeft - (Date.now() - q.at)) + 50);
    return () => clearTimeout(t);
  }, [q, last, submit]);

  if (!q) return <p className="p-6 text-center font-pixel">{msg ?? "…"}</p>;
  return (
    <div className="space-y-3 px-3 pb-8 pt-6 lg:px-0">
      <p className="text-center font-pixel text-[13px] text-[#c9c3b6]">Question {q.index + 1} / {q.rounds}{q.grade ? ` · Grade ${q.grade}` : ""}</p>
      <Panel className="text-center">
        <p className="font-pixel text-[18px]">{q.prompt}</p>
        <div className="mt-2 h-2 overflow-hidden rounded bg-[#1a1626]"><div className="h-full bg-[#ffb13d] transition-[width] duration-200" style={{ width: `${(left / q.timerMs) * 100}%` }} /></div>
        <p className="mt-1 font-pixel text-[13px]">{Math.ceil(left / 1000)}s</p>
      </Panel>
      {last && (
        <StrikeScene
          key={q.index}
          attacker={hero}
          target={{ kind: "hero", look: foe }}
          tier={last.tier as Tier | null}
          dealt={last.tier ? STRIKE_DAMAGE[last.tier as Tier] : 0}
          caption={`Question ${q.index + 1}: you vs ${foe.name}`}
        />
      )}
      {last ? (
        <div className="text-center">
          <p className="font-pixel text-[16px]">{last.tier ? <>✓ {last.answer} <span className="border border-black px-1 text-[12px] text-[#1d2224]" style={{ background: tierColor(last.tier) }}>{tierLabel(last.tier)}</span></> : "✗ Time's up"}</p>
          <Button className="mt-3" onClick={next}>{q.index + 1 < q.rounds ? "Next question" : "Finish"}</Button>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="space-y-2">
          <label htmlFor="duel-answer" className="sr-only">Your answer</label>
          <input id="duel-answer" autoFocus autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} className="input-pixel w-full" placeholder="Type an answer…" />
          {msg && <p role="alert" className="text-center text-[13px] text-[#ffb3a8]">{msg}</p>}
          <div className="grid grid-cols-[2fr_1fr] gap-2">
            <Button type="submit">Answer</Button>
            <Button type="button" variant="dark" onClick={() => submit(true)}>Skip</Button>
          </div>
        </form>
      )}
    </div>
  );
}
