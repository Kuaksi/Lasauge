"use client";
import { useEffect, useState } from "react";
import { PaperDoll } from "./PaperDoll";
import { PetSprite } from "./PetSprite";
import { cn } from "@/components/ui";
import type { Appearance } from "@/lib/character/appearance";
import type { ClassId } from "@/lib/character/classes";
import { TIER_BY_ID, TIER_RANK, type Tier } from "@/lib/game/config";
import type { EquippedTiers, PoseName } from "@/lib/sprites/hero-manifest";
import { prefersReducedMotion } from "@/lib/client/prefs";
import { CLASS_SPECIALS, RACE_FLOURISHES, type ClassFx } from "@/lib/character/specials";
import { play } from "@/lib/client/sfx";

/** One frame of a boss sheet (4 frames in a row: idle0, idle1, attack, hurt). */
export function BossSprite({ sprite, size, frame, label, className }: { sprite: string; size: number; frame: number; label?: string; className?: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      className={cn("pixelated inline-block", className)}
      style={{ width: size, height: size, backgroundImage: `url(/sprites/monsters/${sprite}.png)`, backgroundSize: `${size * 4}px ${size}px`, backgroundPosition: `-${frame * size}px 0` }}
    />
  );
}

/** A boss that breathes (idle frames) on its own. */
export function IdleBoss({ sprite, size, label, className }: { sprite: string; size: number; label?: string; className?: string }) {
  const [f, setF] = useState(0);
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const iv = setInterval(() => setF((x) => (x ? 0 : 1)), 520);
    return () => clearInterval(iv);
  }, []);
  return <BossSprite sprite={sprite} size={size} frame={f} label={label} className={className} />;
}

export function HpBar({ hp, maxHp, className, animate = true }: { hp: number; maxHp: number; className?: string; animate?: boolean }) {
  const pct = maxHp > 0 ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0;
  return (
    <div className={cn("relative h-4 overflow-hidden border-[3px] border-[#1d2224] bg-[#3a1d22]", className)} role="meter" aria-valuemin={0} aria-valuemax={maxHp} aria-valuenow={hp} aria-label="Boss HP">
      <div className="h-full bg-gradient-to-b from-[#ff5a5a] to-[#c3262f]" style={{ width: `${pct}%`, transition: animate ? "width 700ms steps(14)" : "none" }} />
      <span className="absolute inset-0 text-center font-pixel text-[9px] leading-[10px] text-white [text-shadow:1px_1px_0_#000]">
        {hp.toLocaleString("en-US")} / {maxHp.toLocaleString("en-US")}
      </span>
    </div>
  );
}

export interface StrikeView {
  bossName: string;
  sprite: string;
  /** damage dealt (0 = a miss) */
  dealt: number;
  /** boss HP after the hit */
  hp: number;
  maxHp: number;
  killed: boolean;
  tier: Tier | null;
}

/** where the hero stands at each stage, per special hit */
function heroMove(fx: ClassFx, stage: number): { transform: string; opacity: number } {
  const near = "min(38vw, 210px)";
  if (fx === "slam") return { transform: stage === 1 ? `translate(${near}, -46px)` : stage === 2 ? `translateX(${near})` : "none", opacity: 1 };
  if (fx === "shadow") return { transform: stage === 2 ? "translateX(min(50vw, 270px))" : "none", opacity: stage === 1 ? 0 : 1 };
  return { transform: "none", opacity: 1 };
}

/** little bits of the race's flourish flying out of the boss */
const BURST = [
  [-70, -60], [60, -70], [-90, 0], [85, -10], [-40, 50], [50, 45], [0, -90],
] as const;

/**
 * Your hero hits the raid boss with their class's special (Warrior slam, Rogue shadowstep, Wizard fireball,
 * Shaman lightning, Hunter volley) plus their race's flourish. The boss flinches, the damage number pops
 * (bigger and brighter for rarer answers) and the shared HP bar drains. A wrong answer misses.
 */
export function RaidStrikeScene({ hero, strike, onDone }: { hero: { name: string; cls: ClassId; appearance: Appearance; gear: EquippedTiers; pet?: { sprite: string } | null }; strike: StrikeView; onDone?: () => void }) {
  const hit = strike.dealt > 0;
  const special = CLASS_SPECIALS[hero.cls];
  const flourish = RACE_FLOURISHES[hero.appearance.race] ?? RACE_FLOURISHES.human;
  const fx = special.fx;
  const ranged = fx === "fireball" || fx === "lightning" || fx === "volley";
  const reduced = typeof window !== "undefined" && prefersReducedMotion();
  // 0 idle · 1 wind-up / move · 2 impact · 3 back home
  const [stage, setStage] = useState(reduced ? 3 : 0);
  const [pose, setPose] = useState<PoseName | undefined>();
  const before = strike.hp + strike.dealt;

  useEffect(() => {
    if (reduced) {
      onDone?.();
      return;
    }
    const seq = ranged ? (["cast0", "cast1", "cast1"] as PoseName[]) : (["attack0", "attack1", "attack2"] as PoseName[]);
    const t: ReturnType<typeof setTimeout>[] = [];
    t.push(setTimeout(() => { setStage(1); setPose(seq[0]); play(ranged ? "spell" : "select"); }, 250));
    t.push(setTimeout(() => setPose(seq[1]), 450));
    t.push(setTimeout(() => { setStage(2); setPose(seq[2]); play(hit ? "hit" : "wrong"); }, 700));
    t.push(setTimeout(() => { setStage(3); setPose(undefined); }, 1450));
    t.push(setTimeout(() => onDone?.(), 1700));
    return () => t.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per strike
  }, []);

  const color = strike.tier ? TIER_BY_ID[strike.tier].color : "#c9c3b6";
  const rank = strike.tier ? TIER_RANK[strike.tier] : 0;
  const bossFrame = stage === 2 && hit ? 3 : stage === 2 ? 2 : 0;
  const shownHp = stage >= 2 ? strike.hp : before;
  const move = heroMove(fx, stage);

  return (
    <div className="overflow-hidden rounded-[10px] border-4 border-[#1d2224] bg-[#1d2429] shadow-[0_4px_0_#12171a]">
      <div className="flex items-center gap-2 bg-[#2a1a22] px-2 py-1.5">
        <span className="shrink-0 font-pixel text-[12px] text-[#ffb3a8]">⚔ {strike.bossName}</span>
        <HpBar hp={shownHp} maxHp={strike.maxHp} className="flex-1" />
      </div>
      <div className={cn("relative h-[200px] bg-[radial-gradient(ellipse_at_50%_100%,#4a3a5a_0%,#2a2434_55%,#1d1a26_100%)]", stage === 2 && fx === "slam" && "shake")}>
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-8 bg-[#2f2838]" />
        {/* the special's name */}
        {(stage === 1 || stage === 2) && (
          <p className="pop-in absolute left-2 top-2 font-pixel text-[15px] [text-shadow:2px_2px_0_#000]" style={{ color: special.color }}>
            {special.icon} {special.name.toUpperCase()}!
          </p>
        )}
        {/* lightning: a white flash and a bolt from the sky */}
        {fx === "lightning" && stage === 2 && (
          <>
            <div aria-hidden className="absolute inset-0 bg-white" style={{ animation: "flash 260ms steps(3) forwards" }} />
            <svg aria-hidden className="absolute right-[8%] top-0 h-[150px] w-[90px]" viewBox="0 0 90 150">
              <polyline points="50,0 30,40 55,52 25,95 52,104 38,150" fill="none" stroke={special.color} strokeWidth="7" style={{ filter: `drop-shadow(0 0 6px ${special.color})` }} />
              <polyline points="50,0 30,40 55,52 25,95 52,104 38,150" fill="none" stroke="#fff" strokeWidth="2.5" />
            </svg>
          </>
        )}
        {/* shadowstep: a puff of smoke where the rogue was */}
        {fx === "shadow" && stage === 1 && <span aria-hidden className="pop-in absolute bottom-6 left-[9%] text-[44px] opacity-80">💨</span>}
        {/* the hero */}
        <div className="absolute bottom-3 left-[6%]" style={{ transform: move.transform, opacity: move.opacity, transition: "transform 240ms steps(5), opacity 120ms steps(2)" }}>
          <PaperDoll appearance={hero.appearance} cls={hero.cls} gear={hero.gear} scale={2} pose={pose} facing={fx === "shadow" && stage === 2 ? "left" : "right"} label={hero.name} />
        </div>
        {hero.pet && (
          <div
            className="absolute bottom-3 left-[1%] opacity-90"
            style={{ transform: fx === "volley" && stage === 2 ? "translate(min(52vw, 280px), -20px)" : "none", transition: "transform 260ms steps(5)" }}
          >
            <PetSprite sprite={hero.pet.sprite} size={36} />
          </div>
        )}
        {/* fireball */}
        {fx === "fireball" && stage === 1 && (
          <span aria-hidden className="absolute bottom-[64px] left-[24%] h-7 w-7 rounded-full" style={{ background: `radial-gradient(circle, #fff3b0 0%, ${special.color} 55%, #c3262f 100%)`, boxShadow: `0 0 18px 8px ${special.color}`, animation: "bolt 420ms steps(8) forwards" }} />
        )}
        {/* volley: three arrows */}
        {fx === "volley" && stage === 1 &&
          [0, 1, 2].map((i) => (
            <span key={i} aria-hidden className="absolute left-[22%] h-[3px] w-7 rounded" style={{ bottom: 58 + i * 12, background: special.color, boxShadow: `0 0 6px ${special.color}`, animation: `bolt 380ms steps(7) ${i * 80}ms both` }} />
          ))}
        {/* the boss */}
        <div className={cn("absolute bottom-2 right-[4%]", stage === 2 && hit && "shake", strike.killed && stage === 3 && "boss-down")}>
          <BossSprite sprite={strike.sprite} size={128} frame={bossFrame} label={strike.bossName} />
          {stage === 2 && fx === "fireball" && <span aria-hidden className="absolute left-1/2 top-1/2 h-10 w-10 rounded-full" style={{ background: `radial-gradient(circle, #fff3b0 0%, ${special.color} 50%, transparent 72%)`, animation: "boom 420ms steps(6) forwards" }} />}
          {stage === 2 && fx === "shadow" && (
            <>
              <span aria-hidden className="absolute left-[10%] top-1/2 h-1 w-[80%] origin-left rotate-[35deg] bg-white" style={{ boxShadow: `0 0 8px ${special.color}`, animation: "slash 220ms steps(4) both" }} />
              <span aria-hidden className="absolute left-[10%] top-1/2 h-1 w-[80%] origin-left -rotate-[35deg] bg-white" style={{ boxShadow: `0 0 8px ${special.color}`, animation: "slash 220ms steps(4) 120ms both" }} />
            </>
          )}
          {/* the race's flourish */}
          {stage === 2 && hit &&
            BURST.map(([x, y], i) => (
              <span key={i} aria-hidden className="absolute left-1/2 top-1/2 text-[24px]" style={{ ["--x" as string]: `${x}px`, ["--y" as string]: `${y}px`, animation: `burst 700ms steps(8) ${i * 30}ms both` }}>
                {flourish.emoji}
              </span>
            ))}
        </div>
        {/* slam: a shockwave along the ground */}
        {fx === "slam" && stage === 2 && <span aria-hidden className="absolute bottom-2 right-[14%] h-5 w-24 rounded-[50%] border-4" style={{ borderColor: special.color, animation: "wave 500ms steps(6) forwards" }} />}
        {/* impact */}
        {stage >= 2 && (
          <div aria-live="polite" className="pointer-events-none absolute right-[10%] top-3 text-center">
            {hit ? (
              <p
                className={cn("dmg-pop font-pixel [text-shadow:2px_2px_0_#000]", rank >= TIER_RANK.mythic ? "text-[34px]" : rank >= TIER_RANK.legendary ? "text-[30px]" : rank >= TIER_RANK.epic ? "text-[26px]" : "text-[22px]")}
                style={{ color }}
              >
                -{strike.dealt.toLocaleString("en-US")}
              </p>
            ) : (
              <p className="dmg-pop font-pixel text-[22px] text-[#c9c3b6] [text-shadow:2px_2px_0_#000]">MISS</p>
            )}
            {hit && strike.tier && <p className="font-pixel text-[11px] [text-shadow:1px_1px_0_#000]" style={{ color }}>{TIER_BY_ID[strike.tier].label} hit!</p>}
            {hit && <p className="font-pixel text-[11px] [text-shadow:1px_1px_0_#000]" style={{ color: flourish.color }}>{flourish.emoji} {flourish.name}</p>}
          </div>
        )}
        {strike.killed && stage === 3 && (
          <p className="pop-in absolute inset-x-0 top-[38%] text-center font-pixel text-[24px] text-gold-300 [text-shadow:3px_3px_0_#000]">💀 YOU KILLED IT!</p>
        )}
        <style>{`
          @keyframes bolt { from { transform: translateX(0) } to { transform: translateX(min(46vw, 250px)) } }
          @keyframes boom { from { transform: translate(-50%, -50%) scale(.4); opacity: 1 } to { transform: translate(-50%, -50%) scale(4); opacity: 0 } }
          @keyframes slash { from { transform: scaleX(0) } to { transform: scaleX(1) } }
          @keyframes wave { from { transform: scale(.3); opacity: 1 } to { transform: scale(2.6); opacity: 0 } }
          @keyframes flash { from { opacity: .85 } to { opacity: 0 } }
          @keyframes burst { from { transform: translate(-50%, -50%) scale(.4); opacity: 1 } to { transform: translate(calc(-50% + var(--x)), calc(-50% + var(--y))) scale(1.1); opacity: 0 } }
          @keyframes dmgpop { 0% { transform: translateY(14px) scale(.6); opacity: 0 } 30% { transform: translateY(0) scale(1.25); opacity: 1 } 100% { transform: translateY(-6px) scale(1); opacity: 1 } }
          .dmg-pop { animation: dmgpop 600ms steps(8) forwards }
          @keyframes bossdown { to { transform: translateY(30px) rotate(12deg); opacity: .25; filter: grayscale(1) } }
          .boss-down { animation: bossdown 900ms steps(9) forwards }
        `}</style>
      </div>
    </div>
  );
}
