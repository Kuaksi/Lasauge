"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createArena, type ArenaController } from "@/components/battle/arena";
import { ItemCard } from "@/components/game/ItemCard";
import { useGame } from "@/components/game/GameContext";
import { Button, Panel, cn, useToast } from "@/components/ui";
import type { Appearance } from "@/lib/character/appearance";
import { CLASSES, type ClassId } from "@/lib/character/classes";
import { ABILITIES } from "@/lib/combat/abilities";
import type { Action, HeroProfile, InputLog } from "@/lib/combat/engine";
import { PvpBattle } from "@/lib/combat/pvp";
import { stageSpec } from "@/lib/combat/stages";
import { TIER_DEFS } from "@/lib/game/config";
import { prefersReducedMotion } from "@/lib/client/prefs";
import { play, setMusicOverride } from "@/lib/client/sfx";
import type { ItemView } from "@/lib/server/run";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";

interface Look { appearance: Appearance; cls: ClassId; gear: EquippedTiers }
interface FightView { seed: number; attacker: HeroProfile; ghost: HeroProfile; inputs: Action[] | null; result: "win" | "loss" | null; turns: number | null }
interface DuelAnswerView { index: number; raw?: string | null; answer?: string | null; tier?: string | null; ms?: number }
interface DuelState {
  id: string;
  mode: "hero" | "trivia";
  side: "challenger" | "opponent";
  fair: boolean;
  wager: number;
  status: string;
  accepted: boolean;
  expiresAt: string;
  winner: "me" | "foe" | null;
  ratingDelta: number | null;
  foe: { id: string; name: string; level: number } & Look;
  myFight?: FightView | null;
  theirFight?: FightView | { done: true } | null;
  rounds?: number;
  myAnswers?: DuelAnswerView[];
  theirAnswers?: DuelAnswerView[];
  prompts?: (string | null)[];
}
interface Resolved { winnerId: string | null; ratingDelta: number; chest: ItemView | null }

const tierColor = (t?: string | null) => TIER_DEFS.find((d) => d.id === t)?.color ?? "#6f6a78";
const tierLabel = (t?: string | null) => TIER_DEFS.find((d) => d.id === t)?.label ?? "—";

export function DuelClient({ duelId }: { duelId: string }) {
  const { hero, refresh } = useGame();
  const toast = useToast();
  const [state, setState] = useState<DuelState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"menu" | "fight" | "replay" | "trivia">("menu");
  const [chest, setChest] = useState<ItemView | null>(null);
  const myLook: Look = { appearance: hero.appearance, cls: hero.cls, gear: hero.gear };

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
    if (res?.chest && res.winnerId === hero.id) setChest(res.chest);
    if (res) play(res.winnerId === hero.id ? "levelUp" : "click");
    void refresh();
    void load();
    setView("menu");
  };

  if (error) return <p className="p-6 text-center">{error} <Link href="/arena" className="underline">Back to the arena</Link></p>;
  if (!state) return <p className="p-6 text-center font-pixel">Loading duel…</p>;

  if (view === "fight" || view === "replay") {
    const f = (view === "fight" ? state.myFight : state.theirFight) as FightView | null;
    return (
      <PvpFight
        duelId={duelId}
        replay={view === "replay" ? f : null}
        attackerLook={view === "fight" ? myLook : state.foe}
        ghostLook={view === "fight" ? state.foe : myLook}
        onDone={(res) => (view === "fight" ? onResolved(res) : setView("menu"))}
      />
    );
  }
  if (view === "trivia") return <TriviaRun duelId={duelId} onDone={onResolved} />;

  const needAccept = state.side === "opponent" && !state.accepted && state.status === "open";
  const theirDone = !!state.theirFight && ("done" in state.theirFight || !!(state.theirFight as FightView).result);
  const myDone = state.mode === "hero" ? !!state.myFight?.result : (state.myAnswers?.length ?? 0) >= (state.rounds ?? 5);

  return (
    <div className="space-y-4 px-3 pb-8 pt-3 lg:px-0">
      <p><Link href="/arena" className="font-pixel text-[13px] text-[#8fd3ff] underline">← Arena</Link></p>
      <Panel title={state.mode === "hero" ? "⚔ Hero Battle" : "🧠 Trivia Duel"} className="mt-8 text-center">
        <p className="font-pixel text-[18px]">{hero.name} <span className="text-[#ff8f8f]">vs</span> {state.foe.name}</p>
        <p className="text-[12px] text-[#9aa3b5]">{CLASSES[hero.cls].icon} Lv {hero.level} vs {CLASSES[state.foe.cls].icon} Lv {state.foe.level}{state.fair ? " · Fair Fight" : ""}{state.wager ? ` · ${state.wager} 💠 each` : ""}</p>
        {state.status === "done" && (
          <div className="pop-in mt-3">
            <p className={cn("font-pixel text-[34px] [text-shadow:3px_3px_0_#1d2224]", state.winner === "me" ? "text-gold-300" : state.winner === "foe" ? "text-[#ff6b6b]" : "text-white")}>{state.winner === "me" ? "YOU WIN!" : state.winner === "foe" ? "DEFEAT" : "DRAW"}</p>
            {state.ratingDelta ? <p className="font-pixel text-[14px]">{state.winner === "me" ? "+" : "−"}{state.ratingDelta} rating</p> : null}
          </div>
        )}
        {(state.status === "expired" || state.status === "declined") && <p className="mt-2 font-pixel text-[15px] text-[#c9c3b6]">This challenge was {state.status}. Wagers were refunded.</p>}
        {chest && <div className="mt-3 text-left"><p className="mb-1 text-center font-pixel text-[13px] text-[#9fe0a0]">🎁 First win of the day — loot chest!</p><ItemCard item={chest} cls={hero.cls} /></div>}
      </Panel>

      {needAccept && (
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" variant="green" onClick={() => respond(true)}>Accept</Button>
          <Button size="lg" variant="dark" onClick={() => respond(false)}>Decline</Button>
        </div>
      )}

      {state.mode === "hero" && !needAccept && (
        <Panel title="The Fights" className="mt-8">
          <ul className="space-y-2 text-[14px]">
            <li className="flex items-center justify-between gap-2">
              <span>Your attack on {state.foe.name}&apos;s ghost</span>
              {state.myFight?.result ? <b className={state.myFight.result === "win" ? "text-[#7be38a]" : "text-[#ff8f8f]"}>{state.myFight.result === "win" ? `Won in ${state.myFight.turns} turns` : "Lost"}</b> : state.status === "open" ? <Button size="sm" onClick={() => setView("fight")}>Fight!</Button> : <span>—</span>}
            </li>
            <li className="flex items-center justify-between gap-2">
              <span>{state.foe.name}&apos;s attack on your ghost</span>
              {theirDone ? (
                state.theirFight && !("done" in state.theirFight) ? (
                  <span className="flex items-center gap-2">
                    <b className={(state.theirFight as FightView).result === "loss" ? "text-[#7be38a]" : "text-[#ff8f8f]"}>{(state.theirFight as FightView).result === "win" ? `They won in ${(state.theirFight as FightView).turns}` : "Your ghost held!"}</b>
                    <Button size="sm" variant="dark" onClick={() => setView("replay")}>Watch</Button>
                  </span>
                ) : (
                  <span className="text-[#9aa3b5]">Done — fight yours to watch it</span>
                )
              ) : (
                <span className="text-[#9aa3b5]">Waiting…</span>
              )}
            </li>
          </ul>
          <p className="mt-2 text-[12px] text-[#c9c3b6]">Best of two. If it&apos;s 1–1, whoever won faster takes the duel. Your ghost fights with your real gear and abilities, played by the AI.</p>
        </Panel>
      )}

      {state.mode === "trivia" && !needAccept && (
        <Panel title="Rounds" className="mt-8">
          {!myDone && state.status === "open" ? (
            <div className="text-center">
              <p className="mb-2 text-[14px]">{state.rounds} questions, {20} seconds each. Give the rarest correct answer you can!</p>
              <Button size="lg" onClick={() => setView("trivia")}>{(state.myAnswers?.length ?? 0) > 0 ? "Continue" : "Start"}</Button>
            </div>
          ) : (
            <table className="w-full text-[12px]">
              <thead><tr className="text-[#9aa3b5]"><th className="text-left">#</th><th className="text-left">You</th><th className="text-left">{state.foe.name}</th></tr></thead>
              <tbody>
                {Array.from({ length: state.rounds ?? 5 }, (_, i) => {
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

// ───────────── Hero Battle screen (play or watch a replay) ─────────────

interface PvpSnap {
  turn: number;
  a: { name: string; hp: number; maxHp: number; mp: number; maxMp: number; potions: number; cooldowns: number[]; abilities: string[]; canUse: Record<Action, boolean> };
  b: { name: string; hp: number; maxHp: number };
}
function snapOf(b: PvpBattle): PvpSnap {
  const acts: Action[] = ["attack", "s0", "s1", "s2", "s3", "defend", "potion"];
  return {
    turn: b.turn,
    a: { name: b.a.p.name, hp: b.a.hp, maxHp: b.a.maxHp, mp: Math.round(b.a.mp), maxMp: b.a.maxMp, potions: b.a.potions, cooldowns: [...b.a.cooldowns], abilities: b.a.p.abilities, canUse: Object.fromEntries(acts.map((x) => [x, b.canUse(b.a, x)])) as Record<Action, boolean> },
    b: { name: b.b.p.name, hp: b.b.hp, maxHp: b.b.maxHp },
  };
}

function PvpFight({ duelId, replay, attackerLook, ghostLook, onDone }: { duelId: string; replay: FightView | null; attackerLook: Look; ghostLook: Look; onDone: (res: Resolved | null) => void }) {
  const mount = useRef<HTMLDivElement>(null);
  const arena = useRef<ArenaController | null>(null);
  const battle = useRef<PvpBattle | null>(null);
  const inputs = useRef<InputLog>([]);
  const [snap, setSnap] = useState<PvpSnap | null>(null);
  const [busy, setBusy] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);
  const [result, setResult] = useState<{ result: "win" | "loss"; turns: number; resolved: Resolved | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let destroyed = false;
    (async () => {
      let data: { seed: number; attacker: HeroProfile; ghost: HeroProfile };
      if (replay) data = replay;
      else {
        const r = await fetch(`/api/arena/duel/${duelId}/fight/start`, { method: "POST" });
        const d = await r.json();
        if (!r.ok) return setErr(d.error ?? "Could not start the duel.");
        data = d;
      }
      if (destroyed || !mount.current) return;
      battle.current = new PvpBattle(data.seed, data.attacker, data.ghost);
      setMusicOverride("battle");
      arena.current = await createArena(mount.current, {
        stage: stageSpec(21),
        profile: data.attacker,
        heroLook: attackerLook,
        opponentLook: ghostLook,
        echoes: [],
        reducedMotion: prefersReducedMotion(),
        onBanner: (t) => setBanner(t),
      });
      if (destroyed) return arena.current.destroy();
      setSnap(snapOf(battle.current));
      if (replay?.inputs) {
        for (const a of replay.inputs) {
          if (destroyed || !battle.current || battle.current.over) break;
          await arena.current.playEvents(battle.current.act(a));
          setSnap(snapOf(battle.current));
        }
        setResult({ result: battle.current!.result ?? "loss", turns: battle.current!.turn, resolved: null });
      } else setBusy(false);
    })();
    return () => {
      destroyed = true;
      setMusicOverride(null);
      arena.current?.destroy();
      arena.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 1500);
    return () => clearTimeout(t);
  }, [banner]);

  const act = useCallback(
    async (a: Action) => {
      const b = battle.current;
      if (!b || !arena.current || busy || b.over || replay) return;
      if (!b.canUse(b.a, a)) return;
      setBusy(true);
      play("click");
      inputs.current.push(a);
      await arena.current.playEvents(b.act(a));
      setSnap(snapOf(b));
      if (b.over) {
        const r = await fetch(`/api/arena/duel/${duelId}/fight/finish`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ inputs: inputs.current }) });
        const d = await r.json();
        if (!r.ok) return setErr(d.error ?? "Could not verify the duel.");
        setResult(d);
      } else setBusy(false);
    },
    [busy, duelId, replay],
  );

  useEffect(() => {
    const keys: Record<string, Action> = { KeyA: "attack", Digit1: "s0", Digit2: "s1", Digit3: "s2", Digit4: "s3", KeyD: "defend", KeyQ: "potion" };
    const onKey = (e: KeyboardEvent) => {
      const a = keys[e.code];
      if (a) {
        e.preventDefault();
        void act(a);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act]);

  const b = snap;
  const bar = (hp: number, max: number, color: string, label: string) => (
    <div className="relative h-4 border-2 border-black bg-[#1a1220]" role="progressbar" aria-label={label} aria-valuenow={Math.max(0, hp)} aria-valuemax={max}>
      <div className="h-full transition-[width] duration-300" style={{ width: `${Math.max(0, (hp / max) * 100)}%`, background: color }} />
      <span className="absolute inset-0 flex items-center justify-center font-pixel text-[10px] text-white [text-shadow:1px_1px_0_#000]">{label} {Math.max(0, Math.round(hp))}/{max}</span>
    </div>
  );

  return (
    <div data-fullscreen-fight className="fixed inset-0 z-[60] select-none bg-black [-webkit-touch-callout:none]">
      <div className="relative h-full w-full select-none overflow-hidden">
        <div ref={mount} className="absolute inset-0 [&_canvas]:!h-full [&_canvas]:!w-full" role="img" aria-label="Arena duel" />
        <button type="button" onClick={() => onDone(null)} className="btn-pixel absolute right-2 top-2 z-10 h-10 bg-k-red px-3 font-pixel text-[14px] text-white">✕ {replay ? "Close" : "Exit"}</button>
        {b && (
          <div className="absolute inset-x-2 top-14 mx-auto grid max-w-[560px] grid-cols-2 gap-2">
            <div>
              <p className="font-pixel text-[12px] text-white [text-shadow:1px_1px_0_#000]">{b.a.name}</p>
              {bar(b.a.hp, b.a.maxHp, "#e0403f", "HP")}
              <div className="mt-0.5">{bar(b.a.mp, b.a.maxMp, "#3f7bff", "MP")}</div>
            </div>
            <div>
              <p className="text-right font-pixel text-[12px] text-white [text-shadow:1px_1px_0_#000]">{b.b.name} (ghost)</p>
              {bar(b.b.hp, b.b.maxHp, "#ff7a3d", "HP")}
              <p className="mt-0.5 text-right font-pixel text-[11px] text-[#fff3c4] [text-shadow:1px_1px_0_#000]">Turn {b.turn}</p>
            </div>
          </div>
        )}
        {banner && <p className="pop-in pointer-events-none absolute inset-x-4 top-[30%] text-center font-pixel text-[17px] text-[#ffe066] [text-shadow:2px_2px_0_#000,-2px_-2px_0_#000]">{banner}</p>}
        {b && !replay && (
          <div className="absolute inset-x-2 bottom-2 mx-auto max-w-[560px] rounded-[8px] border-[3px] border-[#1d2224] bg-gradient-to-b from-[#3d484c]/95 to-[#323b3e]/95 p-2">
            <div className="grid grid-cols-4 gap-1.5">
              {[0, 1, 2, 3].map((i) => {
                const sk = ABILITIES[b.a.abilities[i]];
                if (!sk) return <div key={i} className="rounded border-2 border-dashed border-[#1d2224]" />;
                const a = `s${i}` as Action;
                const ok = !busy && b.a.canUse[a];
                const cd = b.a.cooldowns[i];
                return (
                  <button key={i} type="button" disabled={!ok} onClick={() => act(a)} aria-label={`${sk.name}, ${sk.mana} MP`} className={cn("btn-pixel relative flex flex-col items-center px-0.5 py-1.5 text-[10px] leading-tight", ok ? "bg-gradient-to-b from-[#5a7bd6] to-[#2a3f8f] text-white" : "bg-[#3a3448] text-[#aaa]")}>
                    <span aria-hidden className="text-[20px]">{sk.icon}</span>
                    <span className="font-pixel">{sk.name}</span>
                    <span className="font-pixel text-[9px] text-[#8fd3ff]">{sk.mana} MP</span>
                    {cd > 0 && <span className="absolute inset-0 flex items-center justify-center rounded bg-black/60 font-pixel text-[16px]">{cd}T</span>}
                  </button>
                );
              })}
            </div>
            <div className="mt-1.5 grid grid-cols-[2fr_1fr_1fr] gap-1.5">
              <Button size="md" disabled={busy} onClick={() => act("attack")} icon="⚔">Attack</Button>
              <Button size="sm" variant="dark" disabled={busy} onClick={() => act("defend")} icon="🛡">Defend</Button>
              <Button size="sm" variant="dark" disabled={busy || !b.a.canUse.potion} onClick={() => act("potion")} icon="🧪">×{b.a.potions}</Button>
            </div>
          </div>
        )}
        {(result || err) && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60 p-4">
            <div className="frame-wood w-full max-w-[360px] space-y-3 text-center text-[#f4ecd8]">
              {err ? <p>{err}</p> : (
                <>
                  <p className={cn("font-pixel text-[30px]", result!.result === "win" ? "text-gold-300" : "text-[#ff6b6b]")}>{replay ? (result!.result === "win" ? "They won" : "Your ghost held!") : result!.result === "win" ? "VICTORY!" : "DEFEAT"}</p>
                  <p className="text-[13px]">{result!.turns} turns</p>
                  {result!.resolved && <p className="font-pixel text-[14px] text-[#ffe066]">The duel is decided!</p>}
                </>
              )}
              <Button block onClick={() => onDone(result?.resolved ?? null)}>Continue</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ───────────── Trivia Duel questions ─────────────

function TriviaRun({ duelId, onDone }: { duelId: string; onDone: (res: Resolved | null) => void }) {
  const [q, setQ] = useState<{ index: number; rounds: number; prompt: string; msLeft: number; timerMs: number; at: number } | null>(null);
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
      <p className="text-center font-pixel text-[13px] text-[#c9c3b6]">Question {q.index + 1} / {q.rounds}</p>
      <Panel className="text-center">
        <p className="font-pixel text-[18px]">{q.prompt}</p>
        <div className="mt-2 h-2 overflow-hidden rounded bg-[#1a1626]"><div className="h-full bg-[#ffb13d] transition-[width] duration-200" style={{ width: `${(left / q.timerMs) * 100}%` }} /></div>
        <p className="mt-1 font-pixel text-[13px]">{Math.ceil(left / 1000)}s</p>
      </Panel>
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
