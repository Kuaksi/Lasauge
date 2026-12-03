"use client";
import { BLESSING_INFO } from "@/lib/game/blessings";
import { useCallback, useEffect, useRef, useState } from "react";
import { ItemCard } from "@/components/game/ItemCard";
import { LasaugeCelebration } from "@/components/game/LasaugeCelebration";
import { PetSprite } from "@/components/game/PetSprite";
import { useGame } from "@/components/game/GameContext";
import { Button, Modal, Panel, TierBadge, cn, useToast } from "@/components/ui";
import { SLOT_META, TIER_BY_ID, TIER_RANK, TRIVIA, type Tier } from "@/lib/game/config";
import { play, playClip, playLoot } from "@/lib/client/sfx";
import { prefersReducedMotion } from "@/lib/client/prefs";
import type { RetryResult } from "@/lib/server/run";
import type { BonusState } from "@/lib/server/bonus";
import type { AnswerResult, QuestState, RunResults } from "@/lib/server/run";

type Phase = { kind: "loading" } | { kind: "intro" } | { kind: "question" } | { kind: "reveal"; result: AnswerResult } | { kind: "results" } | { kind: "error"; message: string };

async function api<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "Something went wrong.");
  return data as T;
}

export function QuestClient() {
  const { hero, refresh } = useGame();
  const [state, setState] = useState<QuestState | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [results, setResults] = useState<RunResults | null>(null);
  const [busy, setBusy] = useState(false);

  const loadResults = useCallback(async () => {
    setResults(await api<RunResults>("/api/daily/results"));
    setPhase({ kind: "results" });
  }, []);

  const apply = useCallback(
    async (s: QuestState) => {
      setState(s);
      if (s.status === "finished") await loadResults();
      else if (s.current) setPhase({ kind: "question" });
      else setPhase({ kind: "intro" });
    },
    [loadResults],
  );

  useEffect(() => {
    api<QuestState>("/api/daily").then(apply).catch((e: Error) => setPhase({ kind: "error", message: e.message }));
  }, [apply]);

  async function start() {
    setBusy(true);
    play("select");
    try {
      await apply(await api<QuestState>(state?.status === "in_progress" ? "/api/daily/next" : "/api/daily/start", {}));
    } catch (e) {
      setPhase({ kind: "error", message: (e as Error).message });
    }
    setBusy(false);
  }

  async function submit(answer: string, final = false): Promise<string | null> {
    if (!state?.current || busy) return null;
    setBusy(true);
    try {
      const result = await api<AnswerResult | RetryResult>("/api/daily/answer", { index: state.current.index, answer, final });
      if ("retry" in result) {
        setBusy(false);
        play("wrong");
        return result.message;
      }
      setPhase({ kind: "reveal", result });
      void refresh();
    } catch (e) {
      // e.g. answered in another tab: resync
      const s = await api<QuestState>("/api/daily");
      await apply(s);
      setPhase((p) => (p.kind === "question" ? p : { kind: "error", message: (e as Error).message }));
    }
    setBusy(false);
    return null;
  }

  async function next(result: AnswerResult) {
    if (result.runFinished) {
      setBusy(true);
      await loadResults();
      void refresh();
      setBusy(false);
      return;
    }
    setBusy(true);
    try {
      await apply(await api<QuestState>("/api/daily/next", {}));
    } catch (e) {
      setPhase({ kind: "error", message: (e as Error).message });
    }
    setBusy(false);
  }

  if (phase.kind === "loading" || !state) return <p className="p-6 text-center font-pixel text-gold-300">Unrolling the quest scroll…</p>;
  if (phase.kind === "error")
    return (
      <div className="p-4 pt-10">
        <Panel title="Hmm…"><p>{phase.message}</p><Button className="mt-3" onClick={() => location.reload()}>Retry</Button></Panel>
      </div>
    );

  return (
    <div className="px-3 pt-3 lg:mx-auto lg:max-w-[760px] lg:pt-8">
      <Progress state={state} reveal={phase.kind === "reveal" ? phase.result : null} />
      {phase.kind === "intro" && <Intro state={state} onStart={start} busy={busy} />}
      {phase.kind === "question" && state.current && <QuestionCard key={state.current.index} q={state.current} total={state.total} onSubmit={submit} busy={busy} />}
      {phase.kind === "reveal" && <Reveal result={phase.result} cls={hero.cls} onNext={() => next(phase.result)} busy={busy} />}
      {phase.kind === "results" && results && (
        <>
          <BonusQuestions cls={hero.cls} onChange={() => void refresh()} />
          <Results results={results} cls={hero.cls} />
        </>
      )}
    </div>
  );
}

function Progress({ state, reveal }: { state: QuestState; reveal: AnswerResult | null }) {
  const answered = new Map(state.answered.map((a) => [a.index, a]));
  if (reveal) answered.set(reveal.index, { index: reveal.index, slot: reveal.slot, tier: reveal.tier, points: reveal.points, correct: reveal.correct });
  return (
    <ol className="mb-3 flex justify-center gap-2" aria-label="Quest progress">
      {state.slotOrder.map((_slot, i) => {
        const a = answered.get(i);
        const color = a ? (a.tier ? TIER_BY_ID[a.tier].color : "#3a3448") : "#2f383b";
        return (
          <li key={i} className={cn("flex h-11 w-11 flex-col items-center justify-center border-[3px] border-[#1d2224] text-[18px] leading-none", state.current?.index === i && "outline-2 outline-dashed outline-gold-300")} style={{ background: color }} aria-label={`Question ${i + 1}: ${a ? (a.tier ? `${TIER_BY_ID[a.tier].label} ${SLOT_META[a.slot].label}` : "no drop") : "not answered"}`}>
            <span aria-hidden>{a?.tier ? SLOT_META[a.slot].emoji : a ? "✗" : i + 1}</span>
            {a && <span className="font-pixel text-[9px] text-white [text-shadow:1px_1px_0_#000]">{a.points}</span>}
          </li>
        );
      })}
    </ol>
  );
}

function Intro({ state, onStart, busy }: { state: QuestState; onStart: () => void; busy: boolean }) {
  const resuming = state.status === "in_progress";
  return (
    <Panel title={`Daily Quest · ${state.dayLabel}`} className="mt-8">
      <div className="space-y-3 text-[15px] leading-snug">
        <p>7 questions, many right answers. The <b>rarer</b> your answer, the better the loot.</p>
        <ul className="grid grid-cols-3 gap-1.5 text-center text-[12px] leading-tight">
          <li className="rounded bg-black/20 p-2"><span aria-hidden className="block text-[20px]">⏳</span>{TRIVIA.timerSeconds}s each</li>
          <li className="rounded bg-black/20 p-2"><span aria-hidden className="block text-[20px]">🎁</span>Gear for every right answer</li>
          <li className="rounded bg-black/20 p-2"><span aria-hidden className="block text-[20px]">💠</span>Skip: +5 Essence</li>
        </ul>
        <p className="flex items-center justify-center gap-1 text-[11px] text-[#c9c3b6]">
          <span>Common</span>
          {(["common", "uncommon", "rare", "epic", "legendary", "mythic"] as Tier[]).map((t) => <span key={t} title={TIER_BY_ID[t].label} className="inline-block h-2.5 w-5 rounded-sm" style={{ background: TIER_BY_ID[t].color }} />)}
          <span>Mythic</span>
        </p>
        <p className="text-center text-[11px] text-[#9aa3b5]">Small typos are fixed for you.</p>
      </div>
      <Button size="lg" block className="mt-4" onClick={onStart} disabled={busy}>
        {resuming ? `Continue (question ${state.nextIndex + 1} of ${state.total})` : "Start Daily Quest"}
      </Button>
    </Panel>
  );
}

function QuestionCard({ q, total, onSubmit, busy, heading }: { q: Pick<NonNullable<QuestState["current"]>, "index" | "slot" | "prompt" | "difficulty" | "msLeft" | "timerMs">; total: number; onSubmit: (a: string, final?: boolean) => Promise<string | null>; busy: boolean; heading?: string }) {
  const [value, setValue] = useState("");
  const [miss, setMiss] = useState<{ text: string; msg: string; n: number } | null>(null);
  const deadline = useRef(0);
  const [left, setLeft] = useState(q.msLeft);
  const fired = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // The clock is set ONCE per question (from the server's time left) and never restarts on wrong guesses.
  const submitRef = useRef(onSubmit);
  useEffect(() => {
    submitRef.current = onSubmit;
  }, [onSubmit]);
  useEffect(() => {
    inputRef.current?.focus();
    deadline.current = Date.now() + q.msLeft;
    const iv = setInterval(() => {
      const l = Math.max(0, deadline.current - Date.now());
      setLeft(l);
      if (l <= 5000 && l > 0 && Math.ceil(l / 1000) !== Math.ceil((l + 100) / 1000)) play("tick");
      if (l <= 0 && !fired.current) {
        fired.current = true;
        void submitRef.current(inputRef.current?.value ?? "", true);
      }
    }, 100);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a new question is served
  }, [q.index]);

  const secs = Math.ceil(left / 1000);
  const pct = (left / q.timerMs) * 100;
  return (
    <Panel variant="stone" className="mt-2">
      <div className="flex items-center justify-between">
        <span className="border-2 border-[#1d2224] bg-gold-400 px-2 py-1 font-pixel text-[13px] text-ink">
          🎁 Loot Drop
        </span>
        <span className="font-pixel text-[13px] text-[#c9c3b6]">{heading ?? `Q${q.index + 1}/${total}`} · {q.difficulty}</span>
      </div>
      <h1 className="mt-4 text-[22px] font-bold leading-snug text-[#fff7e6]">{q.prompt}</h1>
      <div className="mt-4 flex items-center gap-2">
        <span aria-hidden className={cn("text-[22px]", secs <= 5 && "animate-pulse")}>⏳</span>
        <div className="bar-pixel flex-1" aria-hidden>
          <div className="bar-fill" style={{ width: `${pct}%`, background: secs <= 5 ? "#e0403f" : "#f2c94c", transition: "none" }} />
        </div>
        <span className={cn("w-8 text-right font-pixel text-[16px]", secs <= 5 ? "text-[#ff6b6b]" : "text-gold-300")}>{secs}</span>
      </div>
      <p className="sr-only" role="timer" aria-live={secs % 5 === 0 ? "polite" : "off"}>{secs} seconds left</p>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (fired.current || !value.trim() || busy) return;
          const guess = value;
          void onSubmit(guess).then((msg) => {
            if (msg) {
              setMiss((m) => ({ text: guess, msg, n: (m?.n ?? 0) + 1 }));
              setValue("");
              inputRef.current?.focus();
            }
          });
        }}
      >
        <input
          ref={inputRef}
          className="input-pixel flex-1"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Your answer…"
          aria-label="Your answer"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={120}
          enterKeyHint="send"
          disabled={busy}
        />
        <Button type="submit" disabled={busy || !value.trim()}>Go</Button>
      </form>
      {miss ? (
        <p key={miss.n} role="alert" className="shake mt-2 text-[14px] text-[#ff8f8f]">
          ✗ “{miss.text}” — {miss.msg}
        </p>
      ) : (
        <p className="mt-2 text-[12px] text-[#c9c3b6]">Keep guessing until you hit an answer. Rare answers drop rare loot.</p>
      )}
      <button
        type="button"
        className="mt-2 text-[12px] text-[#c9c3b6] underline underline-offset-2"
        disabled={busy}
        onClick={() => {
          if (fired.current) return;
          fired.current = true;
          void onSubmit("", true);
        }}
      >
        Skip (0 points)
      </button>
    </Panel>
  );
}

function Reveal({ result, cls, onNext, busy, nextLabel }: { result: AnswerResult; cls: Parameters<typeof ItemCard>[0]["cls"]; onNext: () => void; busy: boolean; nextLabel?: string }) {
  const [opened, setOpened] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const toast = useToast();
  useEffect(() => {
    if (!result.correct) {
      play("wrong");
      return;
    }
    // Epic, Legendary or Mythic answer → the special recorded sound
    if (result.tier && TIER_RANK[result.tier] >= TIER_RANK.epic) playClip("epic-answer");
    else play("correct");
    const t = setTimeout(() => {
      setOpened(true);
      if (result.item?.tier !== "lasauge") playLoot(result.item?.tier ?? result.tier!);
      if (result.pet) setTimeout(() => playLoot(result.pet!.rarity), 500);
      if (result.item && result.equipped && result.item.power > result.equipped.power) setTimeout(() => setUpgradeOpen(true), 900);
    }, prefersReducedMotion() ? 50 : 900);
    return () => clearTimeout(t);
  }, [result]);

  async function equip() {
    if (!result.item) return;
    const res = await fetch("/api/items/equip", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itemId: result.item.id }) });
    if (res.ok) {
      play("equip");
      toast(`Equipped ${result.item.name}`, "success");
    } else toast("Could not equip.", "error");
    setUpgradeOpen(false);
  }

  return (
    <Panel variant="stone" className="mt-2">
      <p className="text-[14px] text-[#c9c3b6]">{result.prompt}</p>
      <p className="mt-1 text-[17px]">
        You said: <b>{result.rawText ?? (result.timedOut ? "(time ran out)" : "—")}</b>
      </p>
      {result.correct ? (
        <div className="mt-3 text-center">
          {result.matched && result.matched.toLowerCase() !== (result.rawText ?? "").toLowerCase() && <p className="text-[13px] text-[#c9c3b6]">Counted as <b>{result.matched}</b></p>}
          <p className="mt-1 text-[12px] text-[#c9c3b6]">Answer rarity</p>
          <div className="pop-in flex justify-center"><TierBadge tier={result.tier!} size="lg" /></div>
          <p className="mt-2 font-pixel text-[15px]">
            <span className="text-gold-300">+{result.points} pts</span>
          </p>
          <div className="relative mx-auto mt-4 h-28 w-28">
            {!opened ? (
              <div className="shake absolute inset-0 flex items-center justify-center text-[72px]" style={{ animationIterationCount: "infinite" }} aria-label="Opening loot chest">🧰</div>
            ) : (
              <>
                <Burst color={TIER_BY_ID[result.item?.tier ?? result.tier!].color} rainbow={result.item?.tier === "mythic" || result.item?.tier === "lasauge"} count={result.item?.tier === "lasauge" ? 80 : result.item?.tier === "mythic" ? 40 : result.item?.tier === "legendary" ? 28 : result.item?.tier === "common" ? 8 : 16} />
                <div className="pop-in absolute inset-0 flex items-center justify-center text-[64px]" aria-hidden>✨</div>
              </>
            )}
          </div>
          {opened && result.item && (
            <div className="pop-in mt-2 text-left">
              <ItemCard item={result.item} cls={cls} />
            </div>
          )}
          {opened && result.item?.tier === "lasauge" && <LasaugeCelebration itemName={result.item.name} />}
        </div>
      ) : (
        <div className="mt-4 text-center">
          <p className="pop-in font-pixel text-[28px] text-[#ff6b6b]">✗ {result.timedOut ? "Time's up" : "Wrong"}</p>
          <p className="mt-2 text-[14px]">No drop this time. <span className="text-essence">+{result.essenceGained} 💠 Essence</span></p>
        </div>
      )}
      {result.levelUp && <p className="pop-in mt-3 text-center font-pixel text-[18px] text-gold-300">⬆ LEVEL UP! Lv {result.levelUp.to}</p>}
      {result.raidStrike && (
        <p className={cn("pop-in mt-2 text-center font-pixel text-[13px]", result.tier === "mythic" ? "glow-mythic text-[#ff8fa0] text-[16px]" : "text-[#ffb3a8]")}>
          {result.tier === "mythic" ? "💥 MYTHIC RARITY STRIKE! " : "⚔ Raid strike: "}{result.raidStrike.dealt.toLocaleString("en-US")} damage to the weekly raid boss{result.raidStrike.killed ? " — and it's DEAD!" : "!"}
        </p>
      )}
      {result.blessing && (
        <p className="pop-in mt-3 rounded border-2 border-[#1d2224] bg-[#3a2f5a] px-2 py-1.5 text-center font-pixel text-[14px] text-[#ffe066]">
          ✨ {BLESSING_INFO[result.blessing.kind].icon} {BLESSING_INFO[result.blessing.kind].name}: +{Math.round(result.blessing.pct * 100)}% {BLESSING_INFO[result.blessing.kind].what} until the daily reset!
        </p>
      )}
      {opened && result.pet && (
        <div className="pop-in mt-3 flex items-center gap-3 border-[3px] border-[#1d2224] bg-[#3a4447] p-2">
          <PetSprite sprite={result.pet.sprite} size={56} label={result.pet.name} />
          <div className="text-left">
            <p className="font-pixel text-[14px] text-gold-300">🥚 A pet egg hatched!</p>
            <p className="text-[14px]"><b>{result.pet.name}</b> <TierBadge tier={result.pet.rarity} size="sm" /></p>
            <p className="text-[12px] text-[#c9c3b6]">{result.pet.isNew ? "New companion! Set it active on the Hero screen." : `Already owned — converted to +${result.pet.essence} 💠`}</p>
          </div>
        </div>
      )}
      <Button size="lg" block className="mt-4" onClick={onNext} disabled={busy || (result.correct && !opened)}>
        {nextLabel ?? (result.runFinished ? "See Results" : "Next Question")}
      </Button>

      {result.item && result.equipped && (
        <Modal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} title="UPGRADE! ⬆">
          <ItemCard item={result.item} cls={cls} compareTo={result.equipped} />
          <p className="mt-3 text-[12px] text-[#c9c3b6]">Replaces: {result.equipped.name} (Power {result.equipped.power})</p>
          <div className="mt-3 flex gap-2">
            <Button variant="dark" onClick={() => setUpgradeOpen(false)}>Keep in bag</Button>
            <Button block variant="green" onClick={equip}>Equip</Button>
          </div>
        </Modal>
      )}
    </Panel>
  );
}

function Burst({ color, count, rainbow }: { color: string; count: number; rainbow?: boolean }) {
  const [parts] = useState(() =>
    Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const d = 40 + Math.random() * 40;
      return { x: Math.cos(a) * d, y: Math.sin(a) * d, c: rainbow ? `hsl(${(i * 360) / count} 100% 65%)` : color, s: 4 + Math.floor(Math.random() * 3) * 2 };
    }),
  );
  return (
    <div aria-hidden className="absolute inset-0">
      {parts.map((p, i) => (
        <span key={i} className="absolute left-1/2 top-1/2" style={{ width: p.s, height: p.s, background: p.c, animation: "burst 900ms steps(9) forwards", ["--x" as string]: `${p.x}px`, ["--y" as string]: `${p.y}px` }} />
      ))}
      <style>{`@keyframes burst { from { transform: translate(0,0); opacity: 1; } to { transform: translate(var(--x), var(--y)); opacity: 0; } }`}</style>
    </div>
  );
}

function Results({ results, cls }: { results: RunResults; cls: Parameters<typeof ItemCard>[0]["cls"] }) {
  const toast = useToast();
  /** Copy the results text (ends with a link to the daily quest) — paste it into WhatsApp. */
  async function copy() {
    try {
      await navigator.clipboard.writeText(results.shareText);
    } catch {
      // older browsers / non-secure pages: fall back to a hidden textarea
      const t = document.createElement("textarea");
      t.value = results.shareText;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    toast("Results copied! Paste them in WhatsApp 📋", "success");
  }
  return (
    <div className="space-y-2 pb-4">
      <Panel title={`Results · ${results.dayLabel}`} className="mt-8">
        <div className="grid grid-cols-3 text-center">
          <div><p className="font-pixel text-[26px] text-gold-300">{results.totalScore}</p><p className="text-[12px]">Score</p></div>
          <div><p className="font-pixel text-[26px] text-[#ff9a2e]">🔥{results.streak}</p><p className="text-[12px]">Streak</p></div>
          <div>
            <p className="font-pixel text-[26px] text-[#8fd3ff]">{results.rank ? `#${results.rank}` : "—"}</p>
            <p className="text-[12px]">{results.rank ? `of ${results.players}` : "Verify email to rank"}</p>
          </div>
        </div>
        {results.milestone && (
          <p className="mt-2 text-center text-[13px] text-gold-300">🏅 {results.streak}-day streak! +{results.milestone.essence} 💠{results.milestone.title ? ` · Title: ${results.milestone.title}` : ""}</p>
        )}
        <pre className="mt-3 whitespace-pre-wrap border-2 border-[#1d2224] bg-[#262e31] p-2 text-center text-[14px] leading-relaxed">{results.shareText}</pre>
        <Button block className="mt-3" onClick={() => void copy()} icon="📋">Copy results</Button>
      </Panel>

      <AnswerBoard results={results} />

      {results.answers.some((a) => a.item) && (
        <Panel title="Your Loot" className="mt-10">
          <ul className="space-y-3">
            {results.answers.filter((a) => a.item).map((a) => (
              <li key={a.index}><ItemCard item={a.item!} cls={cls} /></li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

type BoardEntry = { name: string; answer: string | null; tier: Tier | null; points: number; me: boolean };

/**
 * "The catch": one row per question with the chosen player's answer, its rarity and how many other players
 * picked the same thing. Tap a row to see everyone's answers; switch players with the chips on top.
 */
function AnswerBoard({ results }: { results: RunResults }) {
  const { hero } = useGame();
  const [who, setWho] = useState<string>(hero.name);
  const [open, setOpen] = useState<number | null>(null);
  const rows = results.answers.map((a) => {
    const everyone: BoardEntry[] = [
      { name: hero.name, answer: a.correct ? a.matched : a.rawText, tier: a.correct ? a.tier : null, points: a.points, me: true },
      ...a.others.map((o) => ({ name: o.name, answer: o.answer, tier: o.tier, points: o.points, me: false })),
    ];
    return { a, everyone };
  });
  const players = [...new Set(rows.flatMap((r) => r.everyone.map((e) => e.name)))];
  const total = (name: string) => rows.reduce((s, r) => s + (r.everyone.find((e) => e.name === name)?.points ?? 0), 0);
  const key = (x: string | null) => (x ?? "").trim().toLowerCase();
  return (
    <section aria-label="The catch" className="mt-6 rounded-[14px] bg-[#1d2429] px-3 pb-2 pt-3 shadow-[0_6px_0_#12171a]">
      <div className="flex items-baseline gap-2 border-b border-dashed border-white/15 pb-2 font-pixel text-[12px] uppercase tracking-[0.2em]">
        <span className="text-white">The catch</span>
        <span className="truncate text-[#8a9aa3]">tap a row for every answer</span>
      </div>
      {players.length > 1 && (
        <div role="tablist" aria-label="Whose results" className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
          {players.map((n) => (
            <button
              key={n}
              type="button"
              role="tab"
              aria-selected={who === n}
              onClick={() => setWho(n)}
              className={cn("shrink-0 rounded-full px-3 py-1 font-pixel text-[12px]", who === n ? "bg-k-blue text-white" : "bg-white/10 text-[#c9d4d9]")}
            >
              {n === hero.name ? "You" : n} · {total(n)}
            </button>
          ))}
        </div>
      )}
      <ol>
        {rows.map(({ a, everyone }, i) => {
          const e = everyone.find((x) => x.name === who);
          const same = e?.tier ? everyone.filter((x) => x !== e && x.tier && key(x.answer) === key(e.answer)).length : 0;
          const def = e?.tier ? TIER_BY_ID[e.tier] : null;
          const isOpen = open === i;
          return (
            <li key={a.index} className="border-b border-white/10 last:border-0">
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : i)} className="grid w-full grid-cols-[18px_22px_1fr_auto_14px] items-center gap-x-2 py-3 text-left focus-pixel">
                <span className="font-pixel text-[12px] text-[#6f8089]">{i + 1}</span>
                <span aria-hidden className="text-center text-[16px]" style={{ color: def?.color ?? "#ff8f8f" }}>{def ? def.glyph : "✗"}</span>
                <span className="min-w-0">
                  <span className="block font-pixel text-[11px] uppercase leading-snug tracking-[0.12em] text-[#8a9aa3]">{a.prompt}</span>
                  <span className={cn("block truncate text-[19px] font-bold", e?.tier ? "text-white" : "text-[#ff8f8f]")}>{e ? (e.answer ?? "no answer") : "didn't play"}</span>
                  {e?.tier && (
                    <span className="block text-[12px] text-[#8a9aa3]">
                      {same > 0 ? <><b className="font-pixel text-k-blue">{same}</b> other {same === 1 ? "player" : "players"} chose this</> : <b className="text-gold-300">nobody else chose this</b>}
                    </span>
                  )}
                </span>
                <span className="font-pixel text-[16px]" style={{ color: def?.color ?? "#6f8089" }}>{e?.points ?? 0}</span>
                <span aria-hidden className="text-[#6f8089]">{isOpen ? "−" : "+"}</span>
              </button>
              {isOpen && (
                <ul className="mb-3 space-y-1 rounded-[10px] bg-black/25 px-3 py-2 text-[13px]">
                  {everyone.map((x) => (
                    <li key={x.name} className="flex items-center gap-2">
                      <span className={cn("w-24 shrink-0 truncate", x.me ? "text-k-blue" : "text-[#8a9aa3]")}>{x.me ? "You" : x.name}</span>
                      <b className={cn("min-w-0 flex-1 truncate", !x.tier && "font-normal text-[#ff8f8f]")}>{x.answer ?? "no answer"}</b>
                      {x.tier ? <TierBadge tier={x.tier} size="sm" /> : <span className="text-[12px] text-[#ff8f8f]">✗</span>}
                      <span className="w-8 text-right font-pixel text-gold-300">{x.points}</span>
                    </li>
                  ))}
                  {everyone.length === 1 && <li className="text-[#8a9aa3]">Nobody else has finished today yet.</li>}
                </ul>
              )}
              {isOpen && a.allAnswers && <AllAnswers answers={a.allAnswers} />}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Every valid answer to a question, rarest first, with its rarity, points and today's picks. */
function AllAnswers({ answers }: { answers: { canonical: string; tier: Tier; points: number; picks: number; mine: boolean }[] }) {
  const [show, setShow] = useState(false);
  return (
    <div className="mb-3">
      <button type="button" aria-expanded={show} onClick={() => setShow(!show)} className="w-full rounded-[10px] bg-white/5 px-3 py-2 text-left font-pixel text-[12px] uppercase tracking-[0.15em] text-[#c9d4d9] focus-pixel">
        {show ? "▾ Hide" : "▸ See"} all {answers.length} answers
      </button>
      {show && (
        <ul className="mt-1 max-h-[360px] space-y-0.5 overflow-y-auto rounded-[10px] bg-black/25 px-3 py-2 text-[14px]">
          {answers.map((x) => {
            const def = TIER_BY_ID[x.tier];
            return (
              <li key={x.canonical} className={cn("grid grid-cols-[18px_1fr_auto] items-center gap-x-2 py-1", x.mine && "rounded bg-k-blue/25 px-1")}>
                <span aria-hidden className="text-center" style={{ color: def.color }}>{def.glyph}</span>
                <span className="min-w-0">
                  <b className="block truncate text-white">{x.canonical}{x.mine && <span className="ml-1 text-[11px] text-k-blue">← you</span>}</b>
                  <span className="block text-[11px] text-[#8a9aa3]">{def.label}{x.picks ? ` · picked ${x.picks}× today` : ""}</span>
                </span>
                <span className="font-pixel text-[13px]" style={{ color: def.color }}>+{x.points}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Extra questions bought with Essence after the daily quest: XP + loot (30× rarer), no leaderboard points. */
function BonusQuestions({ cls, onChange }: { cls: Parameters<typeof ItemCard>[0]["cls"]; onChange: () => void }) {
  const [state, setState] = useState<BonusState | null>(null);
  const [reveal, setReveal] = useState<AnswerResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    api<BonusState>("/api/bonus").then((s) => alive && setState(s)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  if (!state?.unlocked) return null;

  async function buy() {
    setBusy(true);
    setError(null);
    try {
      setState(await api<BonusState>("/api/bonus/start", {}));
      onChange();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }
  async function answer(text: string, final = false): Promise<string | null> {
    if (!state?.current || busy) return null;
    setBusy(true);
    try {
      const res = await api<AnswerResult | RetryResult>("/api/bonus/answer", { index: state.current.index, answer: text, final });
      setBusy(false);
      if ("retry" in res) {
        play("wrong");
        return res.message;
      }
      setReveal(res);
      onChange();
    } catch (e) {
      setBusy(false);
      setError((e as Error).message);
    }
    return null;
  }
  async function done() {
    setReveal(null);
    setState(await api<BonusState>("/api/bonus"));
  }

  if (reveal) return <Reveal result={reveal} cls={cls} onNext={() => void done()} busy={busy} nextLabel="Done" />;
  if (state.current)
    return <QuestionCard key={`bonus-${state.current.index}`} q={state.current} total={0} heading={`Bonus #${state.current.index + 1}`} onSubmit={answer} busy={busy} />;
  return (
    <Panel title="Bonus Questions" className="mt-10">
      <p className="text-[14px] leading-snug">
        Want more? Spend <b>Essence</b> on extra questions. You get XP and loot, but good loot is <b>30× rarer</b> than on daily questions, and they don&apos;t count for the leaderboards.
      </p>
      <Button block className="mt-3" icon="💠" onClick={() => void buy()} disabled={busy || state.essence < state.cost}>
        Bonus question · {state.cost} Essence
      </Button>
      <p className="mt-1.5 text-center text-[12px] text-[#c9c3b6]">
        You have {state.essence} 💠 · {state.played} played today · price goes up each time
      </p>
      {error && <p className="mt-1 text-center text-[13px] text-[#ff8f8f]">{error}</p>}
    </Panel>
  );
}
