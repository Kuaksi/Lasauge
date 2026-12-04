"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ItemIcon } from "@/components/game/ItemIcon";
import { PetSprite } from "@/components/game/PetSprite";
import { useGame } from "@/components/game/GameContext";
import { HpBar, IdleBoss, RaidStrikeScene } from "@/components/game/RaidStrikeScene";
import { Button, Panel, TierBadge, cn, useToast } from "@/components/ui";
import { SLOT_META, TIER_BY_ID, TIER_RANK, TRIVIA, type Tier } from "@/lib/game/config";
import { STRIKE_DAMAGE } from "@/lib/raid/config";
import { play, playClip, playLoot } from "@/lib/client/sfx";
import type { DailyReward } from "@/lib/server/cosmetics";
import type { RetryResult } from "@/lib/server/run";
import type { AnswerResult, QuestState, RunResults } from "@/lib/server/run";

type Phase = { kind: "loading" } | { kind: "intro" } | { kind: "question" } | { kind: "reveal"; result: AnswerResult } | { kind: "results" } | { kind: "error"; message: string };

async function api<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "Something went wrong.");
  return data as T;
}

export function QuestClient() {
  const { refresh } = useGame();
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
      {phase.kind === "reveal" && <Reveal result={phase.result} raid={state.raid} onNext={() => next(phase.result)} busy={busy} />}
      {phase.kind === "results" && results && <Results results={results} raid={state.raid} />}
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
          <li key={i} className={cn("flex h-11 w-11 flex-col items-center justify-center border-[3px] border-[#1d2224] text-[18px] leading-none", state.current?.index === i && "outline-2 outline-dashed outline-gold-300")} style={{ background: color }} aria-label={`Question ${i + 1}: ${a ? (a.tier ? `${TIER_BY_ID[a.tier].label} answer` : "missed") : "not answered"}`}>
            <span aria-hidden>{a?.tier ? TIER_BY_ID[a.tier].glyph : a ? "✗" : i + 1}</span>
            {a && <span className="font-pixel text-[9px] text-white [text-shadow:1px_1px_0_#000]">{a.points}</span>}
          </li>
        );
      })}
    </ol>
  );
}

function Intro({ state, onStart, busy }: { state: QuestState; onStart: () => void; busy: boolean }) {
  const resuming = state.status === "in_progress";
  const tiers: Tier[] = ["common", "uncommon", "rare", "epic", "legendary", "mythic"];
  return (
    <Panel title={`Daily Quest · ${state.dayLabel}`} className="mt-8">
      <div className="space-y-3 text-[15px] leading-snug">
        <p>{state.total} school questions, from 1st grade up to 10th grade, each with many right answers. Every right answer <b>hits the raid boss</b>, and the <b>rarer</b> your answer, the harder you hit.</p>
        <RaidCard raid={state.raid} />
        <ul className="grid grid-cols-3 gap-1 text-center text-[11px] leading-tight sm:grid-cols-6">
          {tiers.map((t) => (
            <li key={t} className="rounded border-2 border-[#1d2224] bg-black/20 px-1 py-1">
              <span className="block font-pixel" style={{ color: TIER_BY_ID[t].color }}>{TIER_BY_ID[t].label}</span>
              <span className="font-pixel text-white">{STRIKE_DAMAGE[t].toLocaleString("en-US")}</span>
            </li>
          ))}
        </ul>
        <p className="text-center text-[12px] text-[#c9c3b6]">⏳ {TRIVIA.timerSeconds}s each · 🎁 a new cosmetic or pet when you finish · small typos are fixed for you</p>
      </div>
      <Button size="lg" block className="mt-4" onClick={onStart} disabled={busy}>
        {resuming ? `Continue (question ${state.nextIndex + 1} of ${state.total})` : "Start Daily Quest"}
      </Button>
    </Panel>
  );
}

/** The raid boss your answers hit, its HP and what it drops. */
function RaidCard({ raid }: { raid: QuestState["raid"] }) {
  return (
    <Link href="/raid" className="flex items-center gap-3 rounded border-[3px] border-[#1d2224] bg-[#2a1a22] p-2 focus-pixel">
      <IdleBoss sprite={raid.boss.sprite} size={64} label={raid.boss.name} className="shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-pixel text-[14px] text-[#ffb3a8]">⚔ {raid.boss.name}</p>
        <HpBar hp={raid.hp} maxHp={raid.maxHp} className="mt-1" animate={false} />
        <p className="mt-1 truncate text-[11px] text-[#c9c3b6]">Drops: {raid.reward.name}{raid.reward.kind === "pet" ? " (pet)" : ""} for everyone who hits it</p>
      </div>
    </Link>
  );
}

function QuestionCard({ q, total, onSubmit, busy, heading }: { q: Pick<NonNullable<QuestState["current"]>, "index" | "slot" | "prompt" | "difficulty" | "grade" | "subject" | "msLeft" | "timerMs">; total: number; onSubmit: (a: string, final?: boolean) => Promise<string | null>; busy: boolean; heading?: string }) {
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
          ⚔ Raid Strike
        </span>
        <span className="font-pixel text-[13px] text-[#c9c3b6]">{heading ?? `Q${q.index + 1}/${total}`} · {q.grade ? `Grade ${q.grade} · ${q.subject}` : q.difficulty}</span>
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
        <p className="mt-2 text-[12px] text-[#c9c3b6]">Keep guessing until you hit an answer. Rarer answers hit the boss harder.</p>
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

function Reveal({ result, raid, onNext, busy }: { result: AnswerResult; raid: QuestState["raid"]; onNext: () => void; busy: boolean }) {
  const { hero } = useGame();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!result.correct) return;
    // Epic, Legendary or Mythic answer → the special recorded sound
    if (result.tier && TIER_RANK[result.tier] >= TIER_RANK.epic) playClip("epic-answer");
    else play("correct");
  }, [result]);
  const s = result.strike;
  const strike = s
    ? { bossName: s.bossName, sprite: s.sprite, dealt: s.dealt, hp: s.hp, maxHp: s.maxHp, killed: s.killed, tier: result.tier }
    : { bossName: raid.boss.name, sprite: raid.boss.sprite, dealt: 0, hp: raid.hp, maxHp: raid.maxHp, killed: false, tier: null };

  return (
    <div className="mt-2 space-y-2">
      <RaidStrikeScene hero={hero} strike={strike} onDone={() => setDone(true)} />
      <Panel variant="stone">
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
              {s && <span className="text-[#ffb3a8]"> · {s.dealt.toLocaleString("en-US")} damage</span>}
            </p>
            {s?.killed && <p className="pop-in mt-2 font-pixel text-[15px] text-gold-300">💀 You landed the KILL SHOT on {s.bossName}! Everyone who hit it gets {raid.reward.name}.</p>}
          </div>
        ) : (
          <div className="mt-4 text-center">
            <p className="pop-in font-pixel text-[28px] text-[#ff6b6b]">✗ {result.timedOut ? "Time's up" : "Wrong"}</p>
            <p className="mt-2 text-[14px]">Your swing missed {raid.boss.name}. Get the next one!</p>
          </div>
        )}
        {result.reward && done && <RewardCard reward={result.reward} />}
        <Button size="lg" block className="mt-4" onClick={onNext} disabled={busy || !done}>
          {result.runFinished ? "See Results" : "Next Question"}
        </Button>
      </Panel>
    </div>
  );
}

/** Today's reward for finishing the quest: a new cosmetic or a pet. */
function RewardCard({ reward }: { reward: DailyReward }) {
  const { hero } = useGame();
  useEffect(() => {
    playLoot("legendary");
  }, []);
  return (
    <div className="pop-in mt-3 flex items-center gap-3 rounded border-[3px] border-[#1d2224] bg-[#3a2f5a] p-2 text-left">
      {reward.kind === "pet" ? <PetSprite sprite={reward.sprite} size={56} label={reward.name} /> : <ItemIcon slot={reward.slot} tier="mythic" cls={hero.cls} size={60} uniqueId={reward.id} label={reward.name} />}
      <div className="min-w-0">
        <p className="font-pixel text-[13px] text-[#ffe066]">🎁 Daily reward!</p>
        <p className="text-[15px]"><b>{reward.name}</b>{reward.kind === "pet" ? " (pet)" : ` (${SLOT_META[reward.slot].label})`}</p>
        <p className="text-[12px] text-[#c9c3b6]">It&apos;s in your <Link href="/hero" className="underline">Wardrobe</Link>.</p>
      </div>
    </div>
  );
}

function Results({ results, raid }: { results: RunResults; raid: QuestState["raid"] }) {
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
          <p className="mt-2 text-center text-[13px] text-gold-300">🏅 {results.streak}-day streak!{results.milestone.title ? ` Title: ${results.milestone.title}` : ""}</p>
        )}
        <pre className="mt-3 whitespace-pre-wrap border-2 border-[#1d2224] bg-[#262e31] p-2 text-center text-[14px] leading-relaxed">{results.shareText}</pre>
        <Button block className="mt-3" onClick={() => void copy()} icon="📋">Copy results</Button>
        {results.reward && <RewardCard reward={results.reward} />}
        <div className="mt-3"><RaidCard raid={raid} /></div>
      </Panel>

      <AnswerBoard results={results} />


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
