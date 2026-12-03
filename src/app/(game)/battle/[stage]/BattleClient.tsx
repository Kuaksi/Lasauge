"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createArena, type ArenaController } from "@/components/battle/arena";
import { ItemCard } from "@/components/game/ItemCard";
import { PaperDoll } from "@/components/game/PaperDoll";
import { PetSprite } from "@/components/game/PetSprite";
import { useGame } from "@/components/game/GameContext";
import { Button, TierBadge, cn } from "@/components/ui";
import type { Tier } from "@/lib/game/config";
import type { Appearance } from "@/lib/character/appearance";
import type { ClassId } from "@/lib/character/classes";
import { Battle, POTIONS_PER_FIGHT, TRIVIA_STRIKE, loadoutDefs, type Action, type HeroProfile, type InputLog } from "@/lib/combat/engine";
import { BUFFS, type AbilityDef, type BuffId } from "@/lib/combat/abilities";
import { stageSpec, type StageSpec } from "@/lib/combat/stages";
import { ALL_RAID_BOSSES } from "@/lib/raid/config";
import { prefersReducedMotion } from "@/lib/client/prefs";
import { play } from "@/lib/client/sfx";
import type { ItemView } from "@/lib/server/run";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";
import { LasaugeCelebration } from "@/components/game/LasaugeCelebration";
import { PET_GRADE_BY_ID, type PetGrade } from "@/lib/game/pets";

interface StartResponse {
  attemptId: string;
  seed: number;
  stageId: number;
  profile: HeroProfile;
  echoes: { name: string; cls: ClassId; appearance: Appearance; gear: EquippedTiers; level: number }[];
}
interface FinishResponse {
  result: "win" | "loss";
  rewards: { xp: number; essence: number; gold: number } | null;
  drops: ItemView[];
  levelUp: { from: number; to: number } | null;
  firstClear: boolean;
  pet: { id: string; name: string; sprite: string; grade?: PetGrade; upgraded?: boolean } | null;
}
interface Snapshot {
  turn: number;
  hp: number; maxHp: number; mp: number; maxMp: number;
  cooldowns: number[]; potions: number; canUse: Record<Action, boolean>; buffs: string[];
  trivia: { enabled: boolean; cd: number; left: number };
  boss: { name: string; hp: number; maxHp: number; charging: string | null; enraged: boolean };
}

const KEYS: Record<string, Action> = { KeyA: "attack", Digit1: "s0", Digit2: "s1", Digit3: "s2", Digit4: "s3", KeyD: "defend", KeyQ: "potion", KeyT: "trivia" };

function snapshot(b: Battle): Snapshot {
  return {
    turn: b.turn,
    hp: Math.max(0, Math.round(b.hero.hp)), maxHp: b.hero.maxHp, mp: Math.round(b.hero.mp), maxMp: b.hero.maxMp,
    cooldowns: [...b.hero.cooldowns], potions: b.hero.potions,
    canUse: Object.fromEntries((["attack", "s0", "s1", "s2", "s3", "defend", "potion", "trivia"] as Action[]).map((a) => [a, b.canUse(a)])) as Record<Action, boolean>,
    trivia: { enabled: !!b.profile.triviaStrike, cd: b.triviaCooldown(), left: TRIVIA_STRIKE.max - b.triviaUsed },
    buffs: Object.entries(b.hero.buffs).filter(([, v]) => v > 0).map(([k]) => k),
    boss: { name: b.boss.spec.def.name, hp: Math.max(0, b.boss.hp), maxHp: b.boss.maxHp, charging: b.boss.charging, enraged: b.boss.enraged },
  };
}

interface RaidFinish { damage: number; dealt: number; hp: number; killed: boolean; xpGained: number; levelUp: { from: number; to: number } | null; loot: ItemView[] }

/** Campaign stage fight, or (raid) a 15-turn weekly raid fight whose damage hits the shared HP bar. */
export function BattleClient({ stageId, raid = false }: { stageId: number; raid?: false | "weekly" | "daily" }) {
  const raidQ = raid === "daily" ? "?raid=daily" : "";
  const { hero, refresh } = useGame();
  const router = useRouter();
  const mount = useRef<HTMLDivElement>(null);
  const arena = useRef<ArenaController | null>(null);
  const battle = useRef<Battle | null>(null);
  const inputs = useRef<InputLog>([]);
  const attemptId = useRef<string>("");
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ text: string; big: boolean; id: number } | null>(null);
  const [end, setEnd] = useState<FinishResponse | "verifying" | null>(null);
  const [raidEnd, setRaidEnd] = useState<RaidFinish | null>(null);
  const [skills, setSkills] = useState<AbilityDef[]>([]);
  const [stage, setStage] = useState<StageSpec>(() => stageSpec(raid ? 1 : stageId));
  const exitTo = raid ? `/raid${raidQ}` : "/battle";

  useEffect(() => {
    let destroyed = false;
    (async () => {
      const res = raid
        ? await fetch(`/api/raid/fight/start${raidQ}`, { method: "POST" })
        : await fetch("/api/battle/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stageId }) });
      const data = (await res.json()) as StartResponse & { fightId?: string; stage?: StageSpec; error?: string };
      if (!res.ok) return setError(data.error ?? "Could not start the battle.");
      void refresh();
      if (destroyed || !mount.current) return;
      attemptId.current = raid ? data.fightId! : data.attemptId;
      let fightStage = raid && data.stage ? data.stage : stage;
      if (raid && data.stage) {
        // raid art may not be deployed yet: fall back to a stand-in monster
        const sprite = fightStage.enemies[0].def.sprite;
        const ok = await new Promise<boolean>((done) => { const img = new Image(); img.onload = () => done(true); img.onerror = () => done(false); img.src = `/sprites/monsters/${sprite}.png`; });
        if (!ok) fightStage = { ...fightStage, enemies: [{ ...fightStage.enemies[0], def: { ...fightStage.enemies[0].def, sprite: ALL_RAID_BOSSES.find((b) => b.sprite === sprite)?.fallbackSprite ?? "slime-king" } }] };
      }
      setStage(fightStage);
      setSkills(loadoutDefs(data.profile));
      battle.current = new Battle(data.seed, fightStage, data.profile);
      arena.current = await createArena(mount.current, {
        stage: fightStage,
        profile: data.profile,
        heroLook: { appearance: hero.appearance, cls: hero.cls, gear: hero.gear },
        echoes: data.echoes ?? [],
        reducedMotion: prefersReducedMotion(),
        onBanner: (text, big = false) => {
          setBanner({ text, big, id: Date.now() + Math.random() });
        },
      });
      if (destroyed) return arena.current.destroy();
      setSnap(snapshot(battle.current));
      setBusy(false);
    })();
    return () => {
      destroyed = true;
      arena.current?.destroy();
      arena.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageId]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), banner.big ? 2600 : 1700);
    return () => clearTimeout(t);
  }, [banner]);

  const finish = useCallback(async () => {
    setEnd("verifying");
    if (raid) {
      const r = await fetch("/api/raid/fight/finish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fightId: attemptId.current, inputs: inputs.current }) });
      const fin = (await r.json()) as RaidFinish & { error?: string };
      if (!r.ok) {
        setError(fin.error ?? "Could not verify the raid fight.");
        setEnd(null);
        return;
      }
      setRaidEnd(fin);
      setEnd({ result: fin.killed ? "win" : "loss", rewards: null, drops: fin.loot, levelUp: fin.levelUp, firstClear: false, pet: null });
      if (fin.killed) play("levelUp");
      void refresh();
      return;
    }
    const r = await fetch("/api/battle/finish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ attemptId: attemptId.current, inputs: inputs.current }) });
    const fin = (await r.json()) as FinishResponse & { error?: string };
    if (!r.ok) {
      setError(fin.error ?? "Could not verify the battle.");
      setEnd(null);
      return;
    }
    if (fin.levelUp) play("levelUp");
    setEnd(fin);
    void refresh();
  }, [refresh, raid]);

  const perform = useCallback(
    async (a: Action) => {
      const b = battle.current;
      if (!b || !arena.current || b.over || !b.canUse(a)) return setBusy(false);
      play("click");
      inputs.current.push(a);
      const events = b.act(a);
      await arena.current.playEvents(events);
      setSnap(snapshot(b));
      if (b.over) await finish();
      else setBusy(false);
    },
    [finish],
  );

  // ── Trivia Strike: answer a question, the rarer the answer the harder the hit ──
  const [quiz, setQuiz] = useState<
    | { phase: "ask"; prompt: string; deadline: number; timerMs: number }
    | { phase: "result"; correct: boolean; tier: string | null; answer: string | null; mult: number; examples: string[] }
    | null
  >(null);
  const [now, setNow] = useState(0);
  const [guess, setGuess] = useState("");
  const startTrivia = useCallback(async () => {
    const b = battle.current;
    if (!b || busy || !b.canUse("trivia")) return;
    setBusy(true);
    play("click");
    const r = await fetch("/api/battle/trivia", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ attemptId: attemptId.current }) });
    const data = (await r.json().catch(() => ({}))) as { prompt?: string; msLeft?: number; timerMs?: number; error?: string };
    if (!r.ok || !data.prompt) {
      setBanner({ text: data.error ?? "No question right now", big: false, id: Date.now() });
      return setBusy(false);
    }
    setGuess("");
    setNow(Date.now());
    setQuiz({ phase: "ask", prompt: data.prompt, deadline: Date.now() + (data.msLeft ?? 15000), timerMs: data.timerMs ?? 15000 });
  }, [busy]);
  const submitTrivia = useCallback(
    async (text: string) => {
      const b = battle.current;
      if (!b || quiz?.phase !== "ask") return;
      const r = await fetch("/api/battle/trivia", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ attemptId: attemptId.current, answer: text }) });
      const data = (await r.json().catch(() => ({}))) as { correct?: boolean; tier?: string | null; answer?: string | null; mult?: number; examples?: string[]; mults?: number[]; error?: string };
      if (!r.ok || !data.mults) {
        setQuiz(null);
        setBanner({ text: data.error ?? "Couldn't check that answer", big: false, id: Date.now() });
        return setBusy(false);
      }
      // the server's multipliers drive the strike (the same list the server replays with)
      b.profile.triviaMults = data.mults;
      play(data.correct ? "levelUp" : "hit");
      setQuiz({ phase: "result", correct: !!data.correct, tier: data.tier ?? null, answer: data.answer ?? null, mult: data.mult ?? 0.6, examples: data.examples ?? [] });
      setTimeout(() => {
        setQuiz(null);
        void perform("trivia");
      }, data.correct ? 1300 : 2200);
    },
    [quiz, perform],
  );
  // countdown; time out = a weak swing
  useEffect(() => {
    if (quiz?.phase !== "ask") return;
    const iv = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= quiz.deadline) void submitTrivia("");
    }, 200);
    return () => clearInterval(iv);
  }, [quiz, submitTrivia]);

  const act = useCallback(
    async (a: Action) => {
      if (busy || quiz) return;
      if (a === "trivia") return void startTrivia();
      const b = battle.current;
      if (!b || !arena.current || b.over || !b.canUse(a)) return;
      setBusy(true);
      await perform(a);
    },
    [busy, quiz, perform, startTrivia],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const a = KEYS[e.code];
      if (a && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        void act(a);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act]);

  const charging = snap?.boss.charging;

  return (
    <div data-fullscreen-fight className="fixed inset-0 z-[60] select-none bg-black [-webkit-touch-callout:none]">
      <div className="relative h-full w-full overflow-hidden select-none">
        <div ref={mount} className="absolute inset-0 [&_canvas]:!h-full [&_canvas]:!w-full" aria-label={`Boss battle: ${stage.name}`} role="img" />

        {/* top-left status */}
        <div className="absolute left-2 top-2 flex items-start gap-1.5">
          <div className="relative h-14 w-14 overflow-hidden rounded-full border-[3px] border-[#1d2224] bg-[#24304d] shadow-[0_0_0_2px_#f2c94c]">
            <div className="absolute -left-[70px] -top-[102px]"><PaperDoll appearance={hero.appearance} cls={hero.cls} gear={hero.gear} scale={3} animate={false} /></div>
            <span className="absolute bottom-0 left-0 right-0 bg-black/70 text-center font-pixel text-[11px] leading-4 text-gold-300 [text-shadow:1px_1px_0_#000]">{hero.level}</span>
          </div>
          <div className="w-[132px] space-y-1">
            <Meter label="HP" value={snap?.hp ?? 0} max={snap?.maxHp ?? 1} color="#e0403f" />
            <Meter label="MP" value={snap?.mp ?? 0} max={snap?.maxMp ?? 1} color="#3f7bff" />
            <div className="flex gap-0.5 text-[13px] [text-shadow:1px_1px_0_#000]" aria-label="Active buffs">
              {snap?.buffs.map((b) => <span key={b} title={`${BUFFS[b as BuffId].name}: ${BUFFS[b as BuffId].desc}`}>{BUFFS[b as BuffId].icon}</span>)}
            </div>
          </div>
        </div>

        {/* exit the fight */}
        <Link
          href={exitTo}
          onClick={(e) => { if (!end && snap && !window.confirm("Leave this fight? It won't count as a win.")) e.preventDefault(); }}
          className="btn-pixel absolute right-2 top-2 flex h-10 items-center gap-1 bg-k-red px-3 font-pixel text-[14px] text-white"
        >
          ✕ Exit
        </Link>

        {/* boss HP */}
        {snap && (
          <div className="absolute left-1/2 top-[84px] w-[80%] max-w-[560px] -translate-x-1/2">
            <p className="text-center font-pixel text-[13px] text-white [text-shadow:2px_2px_0_#000,-1px_-1px_0_#000]">
              {snap.boss.name} {snap.boss.enraged && <span className="text-[#ff6b6b]">· ENRAGED</span>}
            </p>
            {raid ? (
              <p className="text-center font-pixel text-[16px] text-[#ffe066] [text-shadow:2px_2px_0_#000]">⚔ {(snap.boss.maxHp - snap.boss.hp).toLocaleString("en-US")} damage</p>
            ) : (
              <div className="relative h-3.5 border-2 border-black bg-[#2a1018]" role="progressbar" aria-label="Boss health" aria-valuenow={snap.boss.hp} aria-valuemax={snap.boss.maxHp}>
                <div className="h-full bg-gradient-to-r from-[#ff4d5e] to-[#ff9a2e] transition-[width] duration-300" style={{ width: `${(snap.boss.hp / snap.boss.maxHp) * 100}%` }} />
                <span className="absolute inset-0 flex items-center justify-center font-pixel text-[9px] text-white [text-shadow:1px_1px_0_#000]">{snap.boss.hp}/{snap.boss.maxHp}</span>
              </div>
            )}
            <p className="mt-0.5 text-center font-pixel text-[11px] text-[#fff3c4] [text-shadow:1px_1px_0_#000]">Turn {snap.turn}{stage.turnLimit ? ` / ${stage.turnLimit}` : ""}</p>
          </div>
        )}

        {/* banners */}
        {banner && (banner.big ? (
          <div key={banner.id} className="pop-in pointer-events-none absolute inset-x-0 top-[34%] text-center">
            <p className="text-[11px] tracking-[0.3em] text-[#c8f4ff] [text-shadow:1px_1px_0_#000]">◆ ◇ ◆</p>
            <p className="bg-gradient-to-b from-white via-[#bff4ff] to-[#3fc8ff] bg-clip-text px-2 font-pixel text-[28px] font-bold leading-tight text-transparent [-webkit-text-stroke:1.5px_#0b2a4a] [filter:drop-shadow(0_3px_0_#0b2a4a)]">{banner.text}</p>
            <p className="mt-1 px-4 font-pixel text-[12px] text-white [text-shadow:1px_1px_0_#000]">{stage.isBoss ? stage.zone.boss.intro : "Watch for its charged attacks — Defend or counter them!"}</p>
            <p className="text-[11px] tracking-[0.3em] text-[#c8f4ff] [text-shadow:1px_1px_0_#000]">◆ ◇ ◆</p>
          </div>
        ) : (
          <p key={banner.id} className="pop-in pointer-events-none absolute inset-x-4 top-[28%] text-center font-pixel text-[17px] text-[#ffe066] [text-shadow:2px_2px_0_#000,-2px_-2px_0_#000,2px_-2px_0_#000,-2px_2px_0_#000]">{banner.text}</p>
        ))}

        {/* turn command menu */}
        <div className="absolute inset-x-2 bottom-2 mx-auto max-w-[560px] rounded-[8px] border-[3px] border-[#1d2224] bg-gradient-to-b from-[#3d484c]/95 to-[#323b3e]/95 p-2 shadow-[0_-3px_0_#1d2224]">
          <p className={cn("mb-1.5 text-center font-pixel text-[13px]", charging ? "animate-pulse text-[#ff8f8f]" : "text-gold-300")} role="status" aria-live="polite">
            {!snap ? "Entering the arena…" : charging ? `⚠ ${snap.boss.name} is charging! Defend or counter!` : busy ? "…" : "Your turn — choose an action"}
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {[0, 1, 2, 3].map((i) => {
              const sk = skills[i];
              const a = `s${i}` as Action;
              if (!sk) return <div key={i} className="flex items-center justify-center rounded border-2 border-dashed border-[#1d2224] text-center font-pixel text-[9px] leading-tight text-[#8a6a4a]">Empty slot<br />· Talents ·</div>;
              const cd = snap?.cooldowns[i] ?? 0;
              const ok = !busy && !!snap?.canUse[a];
              const counter = !!sk.counter && !!charging;
              return (
                <button
                  key={sk.name}
                  type="button"
                  disabled={!ok}
                  onClick={() => act(a)}
                  title={`${sk.name}: ${sk.desc} (key ${i + 1})`}
                  aria-label={`${sk.name}, ${sk.mana} MP${cd > 0 ? `, ready in ${cd} turns` : ""}. ${sk.desc}`}
                  className={cn("btn-pixel relative flex flex-col items-center justify-center px-0.5 py-1.5 text-[10px] leading-tight", ok ? "bg-gradient-to-b from-[#5a7bd6] to-[#2a3f8f] text-white" : "bg-[#3a3448] text-[#aaa]", counter && ok && "outline-3 outline-[#ff6b6b] animate-pulse")}
                >
                  <span aria-hidden className="text-[20px] leading-none">{sk.icon}</span>
                  <span className="mt-0.5 font-pixel">{sk.name}</span>
                  <span className="font-pixel text-[9px] text-[#8fd3ff]">{sk.mana} MP</span>
                  {cd > 0 && <span className="absolute inset-0 flex items-center justify-center rounded bg-black/60 font-pixel text-[16px] text-white">{cd}T</span>}
                </button>
              );
            })}
          </div>
          <div className={cn("mt-1.5 grid gap-1.5", snap?.trivia.enabled ? "grid-cols-[2fr_1fr_1fr_1.2fr]" : "grid-cols-[2fr_1fr_1fr]")}>
            <Button size="md" disabled={busy || !snap} onClick={() => act("attack")} icon="⚔">Attack</Button>
            <Button size="sm" variant={charging ? "red" : "dark"} disabled={busy || !snap} onClick={() => act("defend")} icon="🛡">Defend</Button>
            <Button size="sm" variant="dark" disabled={busy || !snap?.canUse.potion} onClick={() => act("potion")} icon="🧪">×{snap?.potions ?? POTIONS_PER_FIGHT}</Button>
            {snap?.trivia.enabled && (
              <button
                type="button"
                disabled={busy || !snap.canUse.trivia}
                onClick={() => act("trivia")}
                title="Trivia Strike: answer a question — the rarer your answer, the harder you hit (key T)"
                aria-label={`Trivia Strike, ${snap.trivia.left} left${snap.trivia.cd > 0 ? `, ready in ${snap.trivia.cd} turns` : ""}`}
                className={cn("btn-pixel relative flex flex-col items-center justify-center px-1 py-1 font-pixel text-[11px] leading-tight", snap.canUse.trivia && !busy ? "bg-gradient-to-b from-[#b45cff] to-[#6a2fa0] text-white" : "bg-[#3a3448] text-[#aaa]")}
              >
                <span aria-hidden className="text-[18px] leading-none">🧠</span>
                Trivia ×{snap.trivia.left}
                {snap.trivia.cd > 0 && snap.trivia.left > 0 && <span className="absolute inset-0 flex items-center justify-center rounded bg-black/60 text-[15px] text-white">{snap.trivia.cd}T</span>}
              </button>
            )}
          </div>
          <p className="mt-1 text-center text-[10px] text-[#b9c5c9]">Keys: A attack · 1–4 skills · D defend · Q potion{snap?.trivia.enabled ? " · T trivia strike" : ""}</p>
        </div>

        {quiz && (
          <div className="absolute inset-x-3 top-[18%] z-20 mx-auto max-w-[480px] rounded-[10px] border-4 border-[#1d2224] bg-gradient-to-b from-[#3a2a5e] to-[#241a3a] p-3 text-center text-white shadow-[0_6px_0_#141020]" role="dialog" aria-label="Trivia Strike">
            {quiz.phase === "ask" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitTrivia(guess);
                }}
              >
                <p className="font-pixel text-[12px] uppercase tracking-wide text-[#d7b8ff]">🧠 Trivia Strike — rarer answer, harder hit!</p>
                <p className="mt-1 font-pixel text-[17px] leading-snug">{quiz.prompt}</p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/40">
                  <div className="h-full bg-[#b45cff] transition-[width] duration-200" style={{ width: `${Math.max(0, Math.min(100, ((quiz.deadline - now) / quiz.timerMs) * 100))}%` }} />
                </div>
                <div className="mt-2 flex gap-2">
                  <input autoFocus aria-label="Your answer" value={guess} onChange={(e) => setGuess(e.target.value)} maxLength={120} autoComplete="off" className="input-pixel flex-1" placeholder="Type an answer…" />
                  <Button type="submit" variant="gold">Strike!</Button>
                </div>
                <p className="mt-1 font-pixel text-[11px] text-[#c9c3b6]">{Math.max(0, Math.ceil((quiz.deadline - now) / 1000))}s · one try · Common ×1.6 … Mythic ×6</p>
              </form>
            ) : (
              <div className="pop-in">
                {quiz.correct ? (
                  <>
                    <p className="font-pixel text-[20px] text-gold-300">{quiz.answer}!</p>
                    <div className="mt-1 flex items-center justify-center gap-2"><TierBadge tier={(quiz.tier ?? "common") as Tier} /> <span className="font-pixel text-[18px]">×{quiz.mult} hit</span></div>
                  </>
                ) : (
                  <>
                    <p className="font-pixel text-[18px] text-[#ff8f8f]">Missed — weak swing (×{quiz.mult})</p>
                    {quiz.examples.length > 0 && <p className="mt-1 text-[12px] text-[#c9c3b6]">e.g. {quiz.examples.join(", ")}</p>}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="absolute inset-x-6 top-1/3 border-4 border-black bg-[#323b3e] p-4 text-center text-white">
            <p className="mb-3">{error}</p>
            <Button onClick={() => router.push("/battle")}>Back to map</Button>
          </div>
        )}

        {end && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60 p-4">
            <div className="frame-wood w-full max-w-[360px] text-[#f4ecd8]">
              {end === "verifying" ? (
                <p className="py-6 text-center font-pixel">Verifying battle…</p>
              ) : (
                raidEnd ? (
                <div className="space-y-3 text-center">
                  <p className={cn("font-pixel text-[28px] [text-shadow:3px_3px_0_#1d2224]", raidEnd.killed ? "text-gold-300" : "text-[#ffe066]")}>{raidEnd.killed ? "KILL SHOT!" : "Raid fight over"}</p>
                  <p className="font-pixel text-[18px]">⚔ {raidEnd.dealt.toLocaleString("en-US")} damage</p>
                  {raidEnd.dealt < raidEnd.damage && <p className="text-[12px] text-[#c9c3b6]">(only {raidEnd.dealt.toLocaleString("en-US")} HP was left)</p>}
                  {raidEnd.killed ? <p className="text-[14px] text-[#9fe0a0]">You finished the boss! Everyone who helped gets loot.</p> : <p className="text-[13px] text-[#c9c3b6]">{raidEnd.hp >= 0 ? `${raidEnd.hp.toLocaleString("en-US")} HP left for the group.` : raid === "daily" ? "Today's raid is over." : "The raid is over for this week."}</p>}
                  {raidEnd.xpGained > 0 && <p className="font-pixel text-[14px] text-[#8fd3ff]">✨ +{raidEnd.xpGained.toLocaleString("en-US")} XP{raidEnd.levelUp ? ` · LEVEL UP! Lv ${raidEnd.levelUp.to}` : ""}</p>}
                  {raidEnd.loot.map((d) => <ItemCard key={d.id} item={d} cls={hero.cls} className="pop-in text-left" />)}
                  <Button block onClick={() => router.push(exitTo)}>Back to the raid</Button>
                </div>
                ) : (
                <div className="space-y-3 text-center">
                  <p className={cn("font-pixel text-[34px] [text-shadow:3px_3px_0_#1d2224]", end.result === "win" ? "text-gold-300" : "text-[#ff6b6b]")}>{end.result === "win" ? "VICTORY!" : "DEFEAT"}</p>
                  {end.result === "win" && end.rewards ? (
                    <>
                      {end.firstClear && <p className="text-[13px] text-[#7be38a]">First clear!</p>}
                      <p className="font-pixel text-[15px]">+{end.rewards.xp} XP · +{end.rewards.essence} 💠 · +{end.rewards.gold} 🪙</p>
                      {end.levelUp && <p className="font-pixel text-[18px] text-gold-300">⬆ LEVEL UP! Lv {end.levelUp.to}</p>}
                      {end.pet && (
                        <div className="pop-in flex items-center justify-center gap-2 rounded border-2 border-[#1d2224] bg-[#2a3f2a] p-2">
                          <PetSprite sprite={end.pet.sprite} size={48} grade={end.pet.grade} />
                          <p className="text-left font-pixel text-[13px] text-[#9fe0a0]">
                            {(() => {
                              const g = PET_GRADE_BY_ID[end.pet.grade ?? "common"];
                              const tag = <span style={{ color: g.color }}>{g.icon} {g.label}</span>;
                              return end.pet.upgraded ? <>🐾 Your {end.pet.name} is now {tag}! (×{g.mult} power)</> : <>🐾 A {tag} {end.pet.name} joined you as a pet!</>;
                            })()}
                            <br /><span className="text-[11px] text-[#c9c3b6]">Choose your pets on the Hero page.</span>
                          </p>
                        </div>
                      )}
                      {end.drops.map((d) => <ItemCard key={d.id} item={d} cls={hero.cls} className="pop-in text-left" />)}
                      {end.drops.filter((d) => d.tier === "lasauge").map((d) => <LasaugeCelebration key={`c-${d.id}`} itemName={d.name} />)}
                    </>
                  ) : (
                    <p className="text-[14px]">The fight cost half an attempt. Upgrade your gear, learn abilities, and Defend when the boss charges!</p>
                  )}
                  <div className="flex gap-2">
                    <Button variant="dark" block onClick={() => router.push("/battle")}>Map</Button>
                    {end.result === "win" && stageId < 50 ? (
                      <Button block onClick={() => router.push(`/battle/${stageId + 1}`)}>Next boss</Button>
                    ) : (
                      <Button block onClick={() => location.reload()}>Retry</Button>
                    )}
                  </div>
                </div>
                )
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Meter({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  return (
    <div className="relative h-[15px] border-2 border-black bg-[#1a1220]" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemax={max}>
      <div className="h-full shadow-[inset_0_2px_0_rgba(255,255,255,0.35)] transition-[width] duration-300" style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%`, background: color }} />
      <span className="absolute inset-0 flex items-center justify-between px-1 font-pixel text-[10px] leading-none text-white [text-shadow:1px_1px_0_#000,-1px_-1px_0_#000,1px_-1px_0_#000,-1px_1px_0_#000]">
        <span>{label}</span>
        <span>{value}/{max}</span>
      </span>
    </div>
  );
}
