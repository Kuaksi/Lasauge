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

const CASTERS: ClassId[] = ["wizard", "shaman"];

/**
 * Your hero runs at the raid boss and hits it: the boss flinches, the damage number pops (bigger and brighter
 * for rarer answers) and the shared HP bar drains. A wrong answer swings and misses.
 */
export function RaidStrikeScene({ hero, strike, onDone }: { hero: { name: string; cls: ClassId; appearance: Appearance; gear: EquippedTiers; pet?: { sprite: string } | null }; strike: StrikeView; onDone?: () => void }) {
  const hit = strike.dealt > 0;
  const caster = CASTERS.includes(hero.cls);
  const reduced = typeof window !== "undefined" && prefersReducedMotion();
  // 0 idle · 1 wind-up / run in · 2 impact · 3 back home
  const [stage, setStage] = useState(reduced ? 3 : 0);
  const [pose, setPose] = useState<PoseName | undefined>();
  const before = strike.hp + strike.dealt;

  useEffect(() => {
    if (reduced) {
      onDone?.();
      return;
    }
    const seq = caster ? (["cast0", "cast1", "cast1"] as PoseName[]) : (["attack0", "attack1", "attack2"] as PoseName[]);
    const t: ReturnType<typeof setTimeout>[] = [];
    t.push(setTimeout(() => { setStage(1); setPose(seq[0]); play(caster ? "spell" : "select"); }, 250));
    t.push(setTimeout(() => setPose(seq[1]), 420));
    t.push(setTimeout(() => { setStage(2); setPose(seq[2]); play(hit ? "hit" : "wrong"); }, 600));
    t.push(setTimeout(() => { setStage(3); setPose(undefined); onDone?.(); }, 1250));
    return () => t.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per strike
  }, []);

  const color = strike.tier ? TIER_BY_ID[strike.tier].color : "#c9c3b6";
  const rank = strike.tier ? TIER_RANK[strike.tier] : 0;
  const bossFrame = stage === 2 && hit ? 3 : stage === 2 ? 2 : 0;
  const shownHp = stage >= 2 ? strike.hp : before;

  return (
    <div className="overflow-hidden rounded-[10px] border-4 border-[#1d2224] bg-[#1d2429] shadow-[0_4px_0_#12171a]">
      <div className="flex items-center gap-2 bg-[#2a1a22] px-2 py-1.5">
        <span className="shrink-0 font-pixel text-[12px] text-[#ffb3a8]">⚔ {strike.bossName}</span>
        <HpBar hp={shownHp} maxHp={strike.maxHp} className="flex-1" />
      </div>
      <div className="relative h-[190px] bg-[radial-gradient(ellipse_at_50%_100%,#4a3a5a_0%,#2a2434_55%,#1d1a26_100%)]">
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-8 bg-[#2f2838]" />
        {/* the hero: runs in (melee) or stays back and fires a bolt (casters) */}
        <div
          className="absolute bottom-3 left-[6%]"
          style={{ transform: `translateX(${!caster && (stage === 1 || stage === 2) ? "min(38vw, 210px)" : "0px"})`, transition: "transform 260ms steps(5)" }}
        >
          <PaperDoll appearance={hero.appearance} cls={hero.cls} gear={hero.gear} scale={2} pose={pose} label={hero.name} />
        </div>
        {hero.pet && (
          <div className="absolute bottom-3 left-[1%] opacity-90">
            <PetSprite sprite={hero.pet.sprite} size={36} />
          </div>
        )}
        {caster && stage === 1 && (
          <span aria-hidden className="absolute bottom-[70px] left-[24%] h-4 w-4 rounded-full" style={{ background: color, boxShadow: `0 0 12px 4px ${color}`, animation: "bolt 240ms steps(6) forwards" }} />
        )}
        {/* the boss */}
        <div className={cn("absolute bottom-2 right-[4%]", stage === 2 && hit && "shake", strike.killed && stage === 3 && "boss-down")}>
          <BossSprite sprite={strike.sprite} size={128} frame={bossFrame} label={strike.bossName} />
        </div>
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
          </div>
        )}
        {strike.killed && stage === 3 && (
          <p className="pop-in absolute inset-x-0 top-[38%] text-center font-pixel text-[24px] text-gold-300 [text-shadow:3px_3px_0_#000]">💀 YOU KILLED IT!</p>
        )}
        <style>{`
          @keyframes bolt { from { transform: translateX(0) } to { transform: translateX(min(46vw, 250px)) } }
          @keyframes dmgpop { 0% { transform: translateY(14px) scale(.6); opacity: 0 } 30% { transform: translateY(0) scale(1.25); opacity: 1 } 100% { transform: translateY(-6px) scale(1); opacity: 1 } }
          .dmg-pop { animation: dmgpop 600ms steps(8) forwards }
          @keyframes bossdown { to { transform: translateY(30px) rotate(12deg); opacity: .25; filter: grayscale(1) } }
          .boss-down { animation: bossdown 900ms steps(9) forwards }
        `}</style>
      </div>
    </div>
  );
}
