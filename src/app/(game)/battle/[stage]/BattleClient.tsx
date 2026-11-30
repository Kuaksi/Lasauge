"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createArena, type ArenaController } from "@/components/battle/arena";
import { ItemCard } from "@/components/game/ItemCard";
import { PaperDoll } from "@/components/game/PaperDoll";
import { useGame } from "@/components/game/GameContext";
import { Button, cn } from "@/components/ui";
import type { Appearance } from "@/lib/character/appearance";
import type { ClassId } from "@/lib/character/classes";
import { Battle, POTIONS_PER_FIGHT, SKILLS, type Action, type HeroProfile, type InputLog } from "@/lib/combat/engine";
import { stageSpec } from "@/lib/combat/stages";
import { prefersReducedMotion } from "@/lib/client/prefs";
import { play, startMusic, stopMusic } from "@/lib/client/sfx";
import type { ItemView } from "@/lib/server/run";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";
import { LasaugeCelebration } from "@/components/game/LasaugeCelebration";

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
}
interface Snapshot {
  turn: number;
  hp: number; maxHp: number; mp: number; maxMp: number;
  cooldowns: number[]; potions: number; canUse: Record<Action, boolean>; buffs: string[];
  boss: { name: string; hp: number; maxHp: number; charging: string | null; enraged: boolean };
}

const BUFF_ICONS: Record<string, string> = { shieldWall: "🛡", smoke: "💨", battleCry: "📯", totem: "🌿", deathMark: "☠", petFrenzy: "🐺" };
const KEYS: Record<string, Action> = { KeyA: "attack", Digit1: "s0", Digit2: "s1", Digit3: "s2", Digit4: "s3", KeyD: "defend", KeyQ: "potion" };

function snapshot(b: Battle): Snapshot {
  return {
    turn: b.turn,
    hp: Math.max(0, Math.round(b.hero.hp)), maxHp: b.hero.maxHp, mp: Math.round(b.hero.mp), maxMp: b.hero.maxMp,
    cooldowns: [...b.hero.cooldowns], potions: b.hero.potions,
    canUse: Object.fromEntries((["attack", "s0", "s1", "s2", "s3", "defend", "potion"] as Action[]).map((a) => [a, b.canUse(a)])) as Record<Action, boolean>,
    buffs: Object.entries(b.hero.buffs).filter(([, v]) => v > 0).map(([k]) => k),
    boss: { name: b.boss.spec.def.name, hp: Math.max(0, b.boss.hp), maxHp: b.boss.maxHp, charging: b.boss.charging, enraged: b.boss.enraged },
  };
}

export function BattleClient({ stageId }: { stageId: number }) {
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
  const [log, setLog] = useState<string[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [ultimate, setUltimate] = useState(false);
  const stage = stageSpec(stageId);
  const skills = SKILLS[hero.cls];

  useEffect(() => {
    let destroyed = false;
    (async () => {
      const res = await fetch("/api/battle/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stageId }) });
      const data = (await res.json()) as StartResponse & { error?: string };
      if (!res.ok) return setError(data.error ?? "Could not start the battle.");
      void refresh();
      if (destroyed || !mount.current) return;
      attemptId.current = data.attemptId;
      setUltimate(data.profile.ultimate);
      battle.current = new Battle(data.seed, stage, data.profile);
      startMusic("battle");
      arena.current = await createArena(mount.current, {
        stage,
        profile: data.profile,
        heroLook: { appearance: hero.appearance, cls: hero.cls, gear: hero.gear },
        echoes: data.echoes,
        reducedMotion: prefersReducedMotion(),
        onBanner: (text, big = false) => {
          setBanner({ text, big, id: Date.now() + Math.random() });
          setLog((l) => [...l.slice(-40), text]);
        },
      });
      if (destroyed) return arena.current.destroy();
      setSnap(snapshot(battle.current));
      setBusy(false);
    })();
    return () => {
      destroyed = true;
      stopMusic();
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
    stopMusic();
    setEnd("verifying");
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
  }, [refresh]);

  const act = useCallback(
    async (a: Action) => {
      const b = battle.current;
      if (!b || !arena.current || busy || b.over) return;
      if (!b.canUse(a)) return;
      setBusy(true);
      play("click");
      inputs.current.push(a);
      const events = b.act(a);
      for (const e of events) if (e.t === "action") setLog((l) => [...l.slice(-40), `Turn ${b.turn}: ${e.name}`]);
      await arena.current.playEvents(events);
      setSnap(snapshot(b));
      if (b.over) await finish();
      else setBusy(false);
    },
    [busy, finish],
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
    <div className="fixed inset-0 z-[60] bg-black">
      <div className="relative mx-auto h-full w-full max-w-[430px] overflow-hidden select-none">
        <div ref={mount} className="absolute inset-0 [&_canvas]:!h-full [&_canvas]:!w-full" aria-label={`Boss battle: ${stage.name}`} role="img" />

        {/* top-left status */}
        <div className="absolute left-2 top-2 flex items-start gap-1.5">
          <div className="relative h-14 w-14 overflow-hidden rounded-full border-[3px] border-[#1d2224] bg-[#24304d] shadow-[0_0_0_2px_#f2c94c]">
            <div className="absolute -left-[70px] -top-[111px]"><PaperDoll appearance={hero.appearance} cls={hero.cls} gear={hero.gear} scale={3} animate={false} /></div>
            <span className="absolute bottom-0 left-0 right-0 bg-black/70 text-center font-pixel text-[11px] leading-4 text-gold-300 [text-shadow:1px_1px_0_#000]">{hero.level}</span>
          </div>
          <div className="w-[132px] space-y-1">
            <Meter label="HP" value={snap?.hp ?? 0} max={snap?.maxHp ?? 1} color="#e0403f" />
            <Meter label="MP" value={snap?.mp ?? 0} max={snap?.maxMp ?? 1} color="#3f7bff" />
            <div className="flex gap-0.5 text-[13px] [text-shadow:1px_1px_0_#000]" aria-label="Active buffs">
              {snap?.buffs.map((b) => <span key={b} title={b}>{BUFF_ICONS[b]}</span>)}
            </div>
          </div>
        </div>

        {/* top-right menu */}
        <nav aria-label="Battle menu" className="absolute right-2 top-2 grid grid-cols-3 gap-1">
          <HudButton label="Shop" icon="⛺" disabled />
          <Link href="/battle" aria-label="Map"><HudButton label="Map" icon="🗺" /></Link>
          <Link href="/bag" aria-label="Inventory"><HudButton label="Inventory" icon="🎒" /></Link>
          <Link href="/hub" aria-label="Menu"><HudButton label="Menu" icon="📖" /></Link>
          <HudButton label="Chat" icon="💬" onClick={() => setChatOpen((o) => !o)} />
        </nav>

        {/* boss HP */}
        {snap && (
          <div className="absolute left-1/2 top-[84px] w-[80%] -translate-x-1/2">
            <p className="text-center font-pixel text-[13px] text-white [text-shadow:2px_2px_0_#000,-1px_-1px_0_#000]">
              {snap.boss.name} {snap.boss.enraged && <span className="text-[#ff6b6b]">· ENRAGED</span>}
            </p>
            <div className="relative h-3.5 border-2 border-black bg-[#2a1018]" role="progressbar" aria-label="Boss health" aria-valuenow={snap.boss.hp} aria-valuemax={snap.boss.maxHp}>
              <div className="h-full bg-gradient-to-r from-[#ff4d5e] to-[#ff9a2e] transition-[width] duration-300" style={{ width: `${(snap.boss.hp / snap.boss.maxHp) * 100}%` }} />
              <span className="absolute inset-0 flex items-center justify-center font-pixel text-[9px] text-white [text-shadow:1px_1px_0_#000]">{snap.boss.hp}/{snap.boss.maxHp}</span>
            </div>
            <p className="mt-0.5 text-center font-pixel text-[11px] text-[#fff3c4] [text-shadow:1px_1px_0_#000]">Turn {snap.turn}</p>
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

        {chatOpen && (
          <div className="absolute bottom-[236px] left-2 max-h-40 w-60 overflow-y-auto rounded border-2 border-black bg-black/70 p-2 text-[11px] text-white" aria-live="polite">
            {log.length ? log.map((l, i) => <p key={i}>{l}</p>) : <p className="text-[#aaa]">Battle log is empty.</p>}
          </div>
        )}

        {/* turn command menu */}
        <div className="absolute inset-x-2 bottom-2 rounded-[8px] border-[3px] border-[#1d2224] bg-gradient-to-b from-[#3d484c]/95 to-[#323b3e]/95 p-2 shadow-[0_-3px_0_#1d2224]">
          <p className={cn("mb-1.5 text-center font-pixel text-[13px]", charging ? "animate-pulse text-[#ff8f8f]" : "text-gold-300")} role="status" aria-live="polite">
            {!snap ? "Entering the arena…" : charging ? `⚠ ${snap.boss.name} is charging! Defend or counter!` : busy ? "…" : "Your turn — choose an action"}
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {skills.map((sk, i) => {
              const a = `s${i}` as Action;
              if (i === 3 && !ultimate) return <div key={sk.name} className="flex items-center justify-center rounded border-2 border-dashed border-[#1d2224] text-center font-pixel text-[9px] leading-tight text-[#8a6a4a]">🔒 Learn in<br />Ability Tree</div>;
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
          <div className="mt-1.5 grid grid-cols-[2fr_1fr_1fr] gap-1.5">
            <Button size="md" disabled={busy || !snap} onClick={() => act("attack")} icon="⚔">Attack</Button>
            <Button size="sm" variant={charging ? "red" : "dark"} disabled={busy || !snap} onClick={() => act("defend")} icon="🛡">Defend</Button>
            <Button size="sm" variant="dark" disabled={busy || !snap?.canUse.potion} onClick={() => act("potion")} icon="🧪">×{snap?.potions ?? POTIONS_PER_FIGHT}</Button>
          </div>
          <p className="mt-1 text-center text-[10px] text-[#b9c5c9]">Keys: A attack · 1–4 skills · D defend · Q potion</p>
        </div>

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
                <div className="space-y-3 text-center">
                  <p className={cn("font-pixel text-[34px] [text-shadow:3px_3px_0_#1d2224]", end.result === "win" ? "text-gold-300" : "text-[#ff6b6b]")}>{end.result === "win" ? "VICTORY!" : "DEFEAT"}</p>
                  {end.result === "win" && end.rewards ? (
                    <>
                      {end.firstClear && <p className="text-[13px] text-[#7be38a]">First clear!</p>}
                      <p className="font-pixel text-[15px]">+{end.rewards.xp} XP · +{end.rewards.essence} 💠 · +{end.rewards.gold} 🪙</p>
                      {end.levelUp && <p className="font-pixel text-[18px] text-gold-300">⬆ LEVEL UP! Lv {end.levelUp.to}</p>}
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

function HudButton({ label, icon, onClick, disabled }: { label: string; icon: string; onClick?: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={disabled ? `${label} (coming soon)` : label} className={cn("flex h-[42px] w-[42px] flex-col items-center justify-center rounded-md border-2 border-black bg-gradient-to-b from-[#ffffff] to-[#d8b980] shadow-[0_2px_0_#000]", disabled && "opacity-60")}>
      <span aria-hidden className="text-[16px] leading-none">{icon}</span>
      <span className="font-pixel text-[8px] leading-none text-ink">{label}</span>
    </button>
  );
}
