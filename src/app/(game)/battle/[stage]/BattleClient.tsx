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
import { POTIONS_PER_FIGHT, SKILLS, type Action, type Battle, type HeroProfile, type InputLog } from "@/lib/combat/engine";
import { stageSpec } from "@/lib/combat/stages";
import { prefersReducedMotion } from "@/lib/client/prefs";
import { play, startMusic, stopMusic } from "@/lib/client/sfx";
import type { ItemView } from "@/lib/server/run";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";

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
  hp: number; maxHp: number; mp: number; maxMp: number; tick: number;
  cooldowns: number[]; potions: number; canUse: boolean[]; buffs: string[];
  enemies: { key: string; name: string; hp: number; maxHp: number; boss: boolean }[];
}

const DIRS: Record<string, [number, number]> = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0], ul: [-1, -1], ur: [1, -1], dl: [-1, 1], dr: [1, 1],
};

export function BattleClient({ stageId }: { stageId: number }) {
  const { hero, refresh } = useGame();
  const router = useRouter();
  const mount = useRef<HTMLDivElement>(null);
  const ctrl = useRef<ArenaController | null>(null);
  const battleRef = useRef<Battle | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ text: string; big: boolean; id: number } | null>(null);
  const [end, setEnd] = useState<FinishResponse | "verifying" | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const stage = stageSpec(stageId);
  const skills = SKILLS[hero.cls];
  const [ultimate, setUltimate] = useState(false);

  const queue = useCallback((a: Action) => ctrl.current?.queue(a), []);

  useEffect(() => {
    let destroyed = false;
    (async () => {
      const res = await fetch("/api/battle/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stageId }) });
      const data = (await res.json()) as StartResponse & { error?: string };
      if (!res.ok) return setError(data.error ?? "Could not start the battle.");
      void refresh();
      if (destroyed || !mount.current) return;
      setUltimate(data.profile.ultimate);
      startMusic("battle");
      ctrl.current = await createArena(mount.current, {
        seed: data.seed,
        stage,
        profile: data.profile,
        heroLook: { appearance: hero.appearance, cls: hero.cls, gear: hero.gear },
        echoes: data.echoes,
        reducedMotion: prefersReducedMotion(),
        onTick: (b) => {
          battleRef.current = b;
          if (b.tick % 2 === 0 || b.over)
            setSnap({
              hp: Math.max(0, Math.round(b.hero.hp)), maxHp: b.hero.maxHp, mp: Math.round(b.hero.mp), maxMp: b.hero.maxMp, tick: b.tick,
              cooldowns: b.hero.cooldowns.map((c, i) => Math.max(0, c - b.tick) / Math.max(1, b.cooldownTicks(i))),
              potions: b.hero.potions,
              canUse: [0, 1, 2, 3].map((i) => b.canUse(`s${i}` as Action)),
              buffs: Object.entries(b.hero.buffs).filter(([, until]) => until > b.tick).map(([k]) => k),
              enemies: b.enemies.map((e) => ({ key: e.key, name: e.spec.def.name, hp: Math.max(0, e.hp), maxHp: e.maxHp, boss: e.spec.isBoss })),
            });
        },
        onBanner: (text, big = false) => {
          setBanner({ text, big, id: Date.now() });
          setLog((l) => [...l.slice(-30), text]);
        },
        onEnd: async (_result, inputs: InputLog) => {
          stopMusic();
          setEnd("verifying");
          const r = await fetch("/api/battle/finish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ attemptId: data.attemptId, inputs }) });
          const fin = (await r.json()) as FinishResponse & { error?: string };
          if (!r.ok) {
            setError(fin.error ?? "Could not verify the battle.");
            setEnd(null);
            return;
          }
          if (fin.levelUp) play("levelUp");
          setEnd(fin);
          void refresh();
        },
      });
      if (destroyed) ctrl.current.destroy();
    })();
    return () => {
      destroyed = true;
      stopMusic();
      ctrl.current?.destroy();
      ctrl.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageId]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), banner.big ? 2600 : 1500);
    return () => clearTimeout(t);
  }, [banner]);

  // keyboard movement (desktop)
  useEffect(() => {
    const held = new Set<string>();
    const update = () => {
      const dx = (held.has("ArrowRight") || held.has("KeyD") ? 1 : 0) - (held.has("ArrowLeft") || held.has("KeyA") ? 1 : 0);
      const dy = (held.has("ArrowDown") || held.has("KeyS") ? 1 : 0) - (held.has("ArrowUp") || held.has("KeyW") ? 1 : 0);
      queue(`m:${dx},${dy}`);
    };
    const keys = ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "KeyW", "KeyA", "KeyS", "KeyD"];
    const down = (e: KeyboardEvent) => { if (keys.includes(e.code) && !held.has(e.code)) { held.add(e.code); update(); e.preventDefault(); } };
    const up = (e: KeyboardEvent) => { if (held.delete(e.code)) update(); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [queue]);

  const boss = snap?.enemies.find((e) => e.boss) ?? null;
  const groupHp = snap ? snap.enemies.reduce((a, e) => a + e.hp, 0) : 0;
  const groupMax = snap ? snap.enemies.reduce((a, e) => a + e.maxHp, 0) : 1;

  return (
    <div className="fixed inset-0 z-[60] bg-black">
      <div className="relative mx-auto h-full w-full max-w-[430px] overflow-hidden select-none">
        <div ref={mount} className="absolute inset-0 [&_canvas]:!h-full [&_canvas]:!w-full" aria-label={`Battle: ${stage.name}`} role="application" />

        {/* top-left status */}
        <div className="absolute left-2 top-2 flex items-start gap-1.5">
          <div className="relative h-14 w-14 overflow-hidden rounded-full border-[3px] border-[#140d08] bg-[#24304d] shadow-[0_0_0_2px_#f2c94c]">
            <div className="absolute -left-[36px] -top-[14px]"><PaperDoll appearance={hero.appearance} cls={hero.cls} gear={hero.gear} scale={2} animate={false} /></div>
            <span className="absolute bottom-0 left-0 right-0 bg-black/70 text-center font-pixel text-[11px] leading-4 text-gold-300 [text-shadow:1px_1px_0_#000]">{hero.level}</span>
          </div>
          <div className="w-[132px] space-y-1">
            <Meter label="HP" value={snap?.hp ?? 0} max={snap?.maxHp ?? 1} color="#e0403f" />
            <Meter label="MP" value={snap?.mp ?? 0} max={snap?.maxMp ?? 1} color="#3f7bff" />
            <div className="flex gap-0.5 text-[13px] [text-shadow:1px_1px_0_#000]" aria-label="Active buffs">
              {snap?.buffs.map((b) => <span key={b} title={b}>{{ shieldWall: "🛡", smoke: "💨", battleCry: "📯", totem: "🌿", deathMark: "☠", petFrenzy: "🐺", bladestorm: "🌀" }[b]}</span>)}
            </div>
          </div>
        </div>

        {/* top-right menu */}
        <nav aria-label="Battle menu" className="absolute right-2 top-2 grid grid-cols-3 gap-1">
          {[
            { label: "Shop", icon: "⛺", href: null },
            { label: "Map", icon: "🗺", href: "/battle" },
            { label: "Inventory", icon: "🎒", href: "/bag" },
            { label: "Menu", icon: "📖", href: "/hub" },
            { label: "Chat", icon: "💬", href: "chat" },
          ].map((b) =>
            b.href === "chat" ? (
              <HudButton key={b.label} label={b.label} icon={b.icon} onClick={() => setChatOpen((o) => !o)} />
            ) : b.href ? (
              <Link key={b.label} href={b.href} aria-label={b.label}><HudButton label={b.label} icon={b.icon} /></Link>
            ) : (
              <HudButton key={b.label} label={b.label} icon={b.icon} disabled />
            ),
          )}
        </nav>

        {/* enemy HP */}
        {snap && (
          <div className="absolute left-1/2 top-[84px] w-[78%] -translate-x-1/2">
            <p className="text-center font-pixel text-[13px] text-white [text-shadow:2px_2px_0_#000,-1px_-1px_0_#000]">{boss ? boss.name : stage.name}</p>
            <div className="h-3 border-2 border-black bg-[#2a1018]">
              <div className="h-full bg-gradient-to-r from-[#ff4d5e] to-[#ff9a2e] transition-[width] duration-150" style={{ width: `${(groupHp / groupMax) * 100}%` }} />
            </div>
          </div>
        )}

        {/* banners */}
        {banner && (banner.big ? (
          <div key={banner.id} className="pop-in pointer-events-none absolute inset-x-0 top-[38%] text-center">
            <p className="text-[11px] tracking-[0.3em] text-[#c8f4ff] [text-shadow:1px_1px_0_#000]">◆ ◇ ◆</p>
            <p className="bg-gradient-to-b from-white via-[#bff4ff] to-[#3fc8ff] bg-clip-text font-pixel text-[30px] font-bold leading-tight text-transparent [-webkit-text-stroke:1.5px_#0b2a4a] [filter:drop-shadow(0_3px_0_#0b2a4a)]">{banner.text}</p>
            <p className="mt-1 font-pixel text-[12px] text-white [text-shadow:1px_1px_0_#000]">{stage.zone.boss.intro}</p>
            <p className="text-[11px] tracking-[0.3em] text-[#c8f4ff] [text-shadow:1px_1px_0_#000]">◆ ◇ ◆</p>
          </div>
        ) : (
          <p key={banner.id} className="pop-in pointer-events-none absolute inset-x-4 top-[30%] text-center font-pixel text-[18px] text-[#ffe066] [text-shadow:2px_2px_0_#000,-2px_-2px_0_#000,2px_-2px_0_#000,-2px_2px_0_#000]">{banner.text}</p>
        ))}

        {/* combat log (Chat) */}
        {chatOpen && (
          <div className="absolute bottom-[190px] left-2 max-h-40 w-56 overflow-y-auto rounded border-2 border-black bg-black/60 p-2 text-[11px] text-white" aria-live="polite">
            {log.length ? log.map((l, i) => <p key={i}>{l}</p>) : <p className="text-[#aaa]">Battle log is empty.</p>}
          </div>
        )}

        {/* bottom-left D-pad */}
        <DPad onMove={(dx, dy) => queue(`m:${dx},${dy}`)} />

        {/* bottom-right skills */}
        <div className="absolute bottom-4 right-3 h-[170px] w-[170px]">
          {skills.map((sk, i) => {
            if (i === 3 && !ultimate) return null;
            const pos = [
              { right: 0, bottom: 0, size: 76 },
              { right: 86, bottom: 0, size: 58 },
              { right: 72, bottom: 66, size: 58 },
              { right: 6, bottom: 88, size: 58 },
            ][i];
            const cd = snap?.cooldowns[i] ?? 0;
            const ready = snap?.canUse[i] ?? false;
            return (
              <button
                key={sk.name}
                type="button"
                aria-label={`${sk.name}${cd > 0 ? ", cooling down" : ""} (key ${i + 1})`}
                onPointerDown={(e) => { e.preventDefault(); queue(`s${i}` as Action); }}
                className={cn("absolute flex items-center justify-center rounded-full border-[3px] border-black text-[26px] shadow-[0_3px_0_#000,inset_0_2px_0_rgba(255,255,255,0.4)] active:translate-y-[2px]", ready ? "bg-gradient-to-b from-[#5a7bd6] to-[#2a3f8f]" : "bg-gradient-to-b from-[#4a4a5a] to-[#24242e]")}
                style={{ right: pos.right, bottom: pos.bottom, width: pos.size, height: pos.size }}
              >
                <span aria-hidden className={cn(!ready && "opacity-50")}>{sk.icon}</span>
                {cd > 0 && <span aria-hidden className="absolute inset-0 rounded-full" style={{ background: `conic-gradient(rgba(0,0,0,0.65) ${cd * 360}deg, transparent 0)` }} />}
                <span aria-hidden className="absolute -bottom-1 rounded bg-black/80 px-1 font-pixel text-[9px] text-[#8fd3ff]">{sk.mana}</span>
              </button>
            );
          })}
          <button
            type="button"
            aria-label={`Potion, ${snap?.potions ?? POTIONS_PER_FIGHT} left (key Q)`}
            onPointerDown={(e) => { e.preventDefault(); queue("potion"); }}
            className="absolute bottom-[96px] right-[132px] flex h-11 w-11 items-center justify-center rounded-full border-[3px] border-black bg-gradient-to-b from-[#ff6b7a] to-[#9b2030] text-[20px] shadow-[0_3px_0_#000]"
          >
            🧪<span className="absolute -right-1 -top-1 rounded-full border-2 border-black bg-white px-1 font-pixel text-[10px] text-black">{snap?.potions ?? POTIONS_PER_FIGHT}</span>
          </button>
        </div>

        {error && (
          <div className="absolute inset-x-6 top-1/3 border-4 border-black bg-[#2b2433] p-4 text-center text-white">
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
                  <p className={cn("font-pixel text-[34px] [text-shadow:3px_3px_0_#140d08]", end.result === "win" ? "text-gold-300" : "text-[#ff6b6b]")}>{end.result === "win" ? "VICTORY!" : "DEFEAT"}</p>
                  {end.result === "win" && end.rewards ? (
                    <>
                      {end.firstClear && <p className="text-[13px] text-[#7be38a]">First clear!</p>}
                      <p className="font-pixel text-[15px]">+{end.rewards.xp} XP · +{end.rewards.essence} 💠 · +{end.rewards.gold} 🪙</p>
                      {end.levelUp && <p className="font-pixel text-[18px] text-gold-300">⬆ LEVEL UP! Lv {end.levelUp.to}</p>}
                      {end.drops.map((d) => <ItemCard key={d.id} item={d} cls={hero.cls} className="pop-in text-left" />)}
                    </>
                  ) : (
                    <p className="text-[14px]">The fight cost half an attempt. Upgrade your gear, learn abilities, dodge the red circles and try again!</p>
                  )}
                  <div className="flex gap-2">
                    <Button variant="dark" block onClick={() => router.push("/battle")}>Map</Button>
                    {end.result === "win" && stageId < 50 ? (
                      <Button block onClick={() => router.push(`/battle/${stageId + 1}`)}>Next stage</Button>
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
      <div className="h-full shadow-[inset_0_2px_0_rgba(255,255,255,0.35)]" style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%`, background: color }} />
      <span className="absolute inset-0 flex items-center justify-between px-1 font-pixel text-[10px] leading-none text-white [text-shadow:1px_1px_0_#000,-1px_-1px_0_#000,1px_-1px_0_#000,-1px_1px_0_#000]">
        <span>{label}</span>
        <span>{value}/{max}</span>
      </span>
    </div>
  );
}

function HudButton({ label, icon, onClick, disabled }: { label: string; icon: string; onClick?: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={disabled ? `${label} (coming soon)` : label} className={cn("flex h-[42px] w-[42px] flex-col items-center justify-center rounded-md border-2 border-black bg-gradient-to-b from-[#f6ead0] to-[#d8b980] shadow-[0_2px_0_#000]", disabled && "opacity-60")}>
      <span aria-hidden className="text-[16px] leading-none">{icon}</span>
      <span className="font-pixel text-[8px] leading-none text-ink">{label}</span>
    </button>
  );
}

/** Translucent 8-way virtual D-pad. Sends a move only when the direction changes. */
function DPad({ onMove }: { onMove: (dx: number, dy: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef("0,0");
  const send = (dx: number, dy: number) => {
    const k = `${dx},${dy}`;
    if (k !== last.current) {
      last.current = k;
      onMove(dx, dy);
    }
  };
  const fromPointer = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    if (Math.hypot(x, y) < 12) return send(0, 0);
    const a = Math.atan2(y, x);
    const oct = Math.round(a / (Math.PI / 4));
    const dirs: [number, number][] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    const [dx, dy] = dirs[(oct + 8) % 8];
    send(dx, dy);
  };
  return (
    <div
      ref={ref}
      role="group"
      aria-label="Movement pad (or use arrow keys / WASD)"
      className="absolute bottom-6 left-4 h-[132px] w-[132px] touch-none rounded-full border-[3px] border-white/40 bg-white/15 backdrop-blur-[1px]"
      onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); fromPointer(e); }}
      onPointerMove={(e) => e.buttons && fromPointer(e)}
      onPointerUp={() => send(0, 0)}
      onPointerCancel={() => send(0, 0)}
    >
      {Object.entries({ up: "▲", down: "▼", left: "◀", right: "▶" }).map(([k, g]) => {
        const [dx, dy] = DIRS[k];
        return (
          <span key={k} aria-hidden className="absolute font-pixel text-[20px] text-white/70" style={{ left: 54 + dx * 44, top: 50 + dy * 44 }}>{g}</span>
        );
      })}
      <span aria-hidden className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/50 bg-white/25" />
    </div>
  );
}
