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
import { RACE_FLOURISHES, specialFor, type ClassFx } from "@/lib/character/specials";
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

export interface HeroLook { name: string; cls: ClassId; appearance: Appearance; gear: EquippedTiers; pet?: { sprite: string } | null }

/** Your hero hits the raid boss with their special (see StrikeScene). */
export function RaidStrikeScene({ hero, strike, onDone }: { hero: HeroLook; strike: StrikeView; onDone?: () => void }) {
  return (
    <StrikeScene
      attacker={hero}
      target={{ kind: "boss", name: strike.bossName, sprite: strike.sprite }}
      tier={strike.tier}
      dealt={strike.dealt}
      hp={{ before: strike.hp + strike.dealt, after: strike.hp, max: strike.maxHp }}
      killed={strike.killed}
      onDone={onDone}
    />
  );
}

/** where the attacker stands at each stage, per special hit */
function heroMove(fx: ClassFx, stage: number): { transform: string; opacity: number } {
  const near = "min(34vw, 190px)";
  if (fx === "slam") return { transform: stage === 1 ? `translate(${near}, -46px)` : stage === 2 ? `translateX(${near})` : "none", opacity: 1 };
  if (fx === "shadow") return { transform: stage === 2 ? "translateX(min(46vw, 250px))" : "none", opacity: stage === 1 ? 0 : 1 };
  if (fx === "genesis") return { transform: stage === 1 || stage === 2 ? "translateY(-26px)" : "none", opacity: 1 };
  return { transform: "none", opacity: 1 };
}

/** little bits of the race's flourish flying out of the target */
const BURST = [[-70, -60], [60, -70], [-90, 0], [85, -10], [-40, 50], [50, 45], [0, -90]] as const;
/** the Creator's starfield */
const STARS = Array.from({ length: 28 }, (_, i) => ({ x: (i * 37) % 100, y: (i * 53) % 85, d: (i % 5) * 160, s: i % 3 === 0 ? 3 : 2 }));
const WORLDS = ["#6fc3ff", "#ff9e5e", "#9fe870"];

/**
 * One hit: the attacker uses their special (Warrior slam, Rogue shadowstep, Wizard fireball, Shaman lightning,
 * Hunter volley, or the Creator's Genesis) on a raid boss or a duel opponent, with their race's flourish.
 * `flip` puts the attacker on the right (your opponent hitting you).
 */
export function StrikeScene({
  attacker,
  target,
  tier,
  dealt,
  hp,
  killed,
  flip,
  caption,
  onDone,
}: {
  attacker: HeroLook;
  target: { kind: "boss"; name: string; sprite: string } | { kind: "hero"; look: HeroLook };
  tier: Tier | null;
  /** number shown on a hit (0 = miss) */
  dealt: number;
  hp?: { before: number; after: number; max: number };
  killed?: boolean;
  flip?: boolean;
  /** shown in the top bar when there's no HP bar */
  caption?: string;
  onDone?: () => void;
}) {
  const hit = dealt > 0;
  const special = specialFor(attacker.cls, attacker.appearance.race);
  const flourish = RACE_FLOURISHES[attacker.appearance.race] ?? RACE_FLOURISHES.human;
  const fx = special.fx;
  const genesis = fx === "genesis";
  const ranged = fx === "fireball" || fx === "lightning" || fx === "volley" || genesis;
  const reduced = typeof window !== "undefined" && prefersReducedMotion();
  // 0 idle · 1 wind-up / move · 2 impact · 3 back home
  const [stage, setStage] = useState(reduced ? 3 : 0);
  const [pose, setPose] = useState<PoseName | undefined>();
  const targetName = target.kind === "boss" ? target.name : target.look.name;

  useEffect(() => {
    if (reduced) {
      onDone?.();
      return;
    }
    const seq = ranged ? (["cast0", "cast1", "cast1"] as PoseName[]) : (["attack0", "attack1", "attack2"] as PoseName[]);
    // Genesis takes its time
    const T = genesis ? { wind: 250, mid: 700, hit: 1350, home: 2300, done: 2600 } : { wind: 250, mid: 450, hit: 700, home: 1450, done: 1700 };
    const t: ReturnType<typeof setTimeout>[] = [];
    t.push(setTimeout(() => { setStage(1); setPose(seq[0]); play(ranged ? "spell" : "select"); }, T.wind));
    t.push(setTimeout(() => setPose(seq[1]), T.mid));
    t.push(setTimeout(() => { setStage(2); setPose(seq[2]); play(hit ? (genesis ? "levelUp" : "hit") : "wrong"); }, T.hit));
    t.push(setTimeout(() => { setStage(3); setPose(undefined); }, T.home));
    t.push(setTimeout(() => onDone?.(), T.done));
    return () => t.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per strike
  }, []);

  const color = tier ? TIER_BY_ID[tier].color : "#c9c3b6";
  const rank = tier ? TIER_RANK[tier] : 0;
  const bossFrame = stage === 2 && hit ? 3 : stage === 2 ? 2 : 0;
  const move = heroMove(fx, stage);
  const hurt = stage === 2 && hit;
  // labels sit over the target: on the right, or on the left when flipped
  const side = flip ? "left-[6%]" : "right-[6%]";

  return (
    <div className="overflow-hidden rounded-[10px] border-4 border-[#1d2224] bg-[#1d2429] shadow-[0_4px_0_#12171a]">
      <div className="flex items-center gap-2 bg-[#2a1a22] px-2 py-1.5">
        {hp ? (
          <>
            <span className="shrink-0 font-pixel text-[12px] text-[#ffb3a8]">⚔ {targetName}</span>
            <HpBar hp={stage >= 2 ? hp.after : hp.before} maxHp={hp.max} className="flex-1" />
          </>
        ) : (
          <span className="font-pixel text-[12px] text-[#ffb3a8]">{caption ?? `⚔ ${attacker.name} → ${targetName}`}</span>
        )}
      </div>
      <div className={cn("relative h-[200px] bg-[radial-gradient(ellipse_at_50%_100%,#4a3a5a_0%,#2a2434_55%,#1d1a26_100%)]", stage === 2 && (fx === "slam" || genesis) && hit && "shake")}>
        {/* Genesis: the cosmos opens */}
        {genesis && (stage === 1 || stage === 2) && (
          <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 30% 40%, #3b2a7a 0%, #141a4a 45%, #05061a 100%)", animation: "fadein 400ms steps(5) both" }}>
            {STARS.map((st, i) => (
              <span key={i} className="absolute rounded-full bg-white" style={{ left: `${st.x}%`, top: `${st.y}%`, width: st.s, height: st.s, animation: `twinkle 700ms steps(3) ${st.d}ms infinite alternate` }} />
            ))}
            <span className="absolute left-[18%] top-[10%] h-24 w-40 rounded-[50%] opacity-50 blur-md" style={{ background: "radial-gradient(ellipse, #ff7ad9 0%, transparent 70%)" }} />
          </div>
        )}
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-8 bg-[#2f2838]" style={{ opacity: genesis && (stage === 1 || stage === 2) ? 0.35 : 1 }} />

        {/* everything that moves; mirrored when your opponent is the one hitting */}
        <div className="absolute inset-0" style={flip ? { transform: "scaleX(-1)" } : undefined}>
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
          {/* Genesis: a pillar of light and the world going white */}
          {genesis && stage === 2 && (
            <>
              <div aria-hidden className="absolute right-[6%] top-0 h-full w-[120px]" style={{ background: "linear-gradient(90deg, transparent, #fff6c8 30%, #ffffff 50%, #fff6c8 70%, transparent)", boxShadow: "0 0 40px 16px #ffe9a8", animation: "pillar 600ms steps(6) both" }} />
              <div aria-hidden className="absolute inset-0 bg-white" style={{ animation: "flash 420ms steps(4) 120ms both" }} />
            </>
          )}
          {/* shadowstep: a puff of smoke where the rogue was */}
          {fx === "shadow" && stage === 1 && <span aria-hidden className="pop-in absolute bottom-6 left-[9%] text-[44px] opacity-80">💨</span>}

          {/* the attacker */}
          <div className="absolute bottom-3 left-[6%]" style={{ transform: move.transform, opacity: move.opacity, transition: genesis ? "transform 500ms steps(6)" : "transform 240ms steps(5), opacity 120ms steps(2)" }}>
            {/* Genesis: a halo above, a constellation ring below, three worlds in orbit */}
            {genesis && (stage === 1 || stage === 2) && (
              <>
                <span aria-hidden className="absolute left-1/2 top-[10px] h-2.5 w-10 -translate-x-1/2 rounded-[50%] border-[3px] border-[#ffe066]" style={{ boxShadow: "0 0 10px 3px #ffd23f", animation: "twinkle 500ms steps(3) infinite alternate" }} />
                <span aria-hidden className="absolute -bottom-1 left-1/2 h-3 w-20 -translate-x-1/2 rounded-[50%] border-2 border-dashed border-[#9fd0ff]" style={{ boxShadow: "0 0 10px 2px #6fa8ff", animation: "twinkle 400ms steps(3) infinite alternate" }} />
                {stage === 1 &&
                  WORLDS.map((c, i) => (
                    <span key={c} aria-hidden className="absolute left-1/2 top-1/2 h-3.5 w-3.5 rounded-full" style={{ background: c, boxShadow: `0 0 8px 2px ${c}`, animation: `orbit 900ms linear ${i * 300}ms infinite` }} />
                  ))}
              </>
            )}
            <PaperDoll appearance={attacker.appearance} cls={attacker.cls} gear={attacker.gear} scale={2} pose={pose} facing={fx === "shadow" && stage === 2 ? "left" : "right"} label={attacker.name} />
          </div>
          {attacker.pet && (
            <div className="absolute bottom-3 left-[1%] opacity-90" style={{ transform: fx === "volley" && stage === 2 ? "translate(min(48vw, 260px), -20px)" : "none", transition: "transform 260ms steps(5)" }}>
              <PetSprite sprite={attacker.pet.sprite} size={36} />
            </div>
          )}
          {/* Genesis: the three worlds crash into the target */}
          {genesis && stage === 2 &&
            WORLDS.map((c, i) => (
              <span key={c} aria-hidden className="absolute bottom-[90px] left-[16%] h-5 w-5 rounded-full" style={{ background: c, boxShadow: `0 0 12px 4px ${c}`, animation: `crash 380ms steps(6) ${i * 70}ms both` }} />
            ))}
          {/* fireball */}
          {fx === "fireball" && stage === 1 && (
            <span aria-hidden className="absolute bottom-[64px] left-[24%] h-7 w-7 rounded-full" style={{ background: `radial-gradient(circle, #fff3b0 0%, ${special.color} 55%, #c3262f 100%)`, boxShadow: `0 0 18px 8px ${special.color}`, animation: "bolt 420ms steps(8) forwards" }} />
          )}
          {/* volley: three arrows */}
          {fx === "volley" && stage === 1 &&
            [0, 1, 2].map((i) => (
              <span key={i} aria-hidden className="absolute left-[22%] h-[3px] w-7 rounded" style={{ bottom: 58 + i * 12, background: special.color, boxShadow: `0 0 6px ${special.color}`, animation: `bolt 380ms steps(7) ${i * 80}ms both` }} />
            ))}

          {/* the target */}
          <div className={cn("absolute bottom-2 right-[4%]", hurt && "shake", killed && stage === 3 && "boss-down", genesis && hurt && "glitch")}>
            {target.kind === "boss" ? (
              <BossSprite sprite={target.sprite} size={128} frame={bossFrame} label={target.name} />
            ) : (
              <div className={cn("mb-1", hurt && "hit-flash")}>
                <PaperDoll appearance={target.look.appearance} cls={target.look.cls} gear={target.look.gear} scale={2} facing="left" label={target.look.name} />
              </div>
            )}
            {stage === 2 && fx === "fireball" && <span aria-hidden className="absolute left-1/2 top-1/2 h-10 w-10 rounded-full" style={{ background: `radial-gradient(circle, #fff3b0 0%, ${special.color} 50%, transparent 72%)`, animation: "boom 420ms steps(6) forwards" }} />}
            {stage === 2 && fx === "shadow" && (
              <>
                <span aria-hidden className="absolute left-[10%] top-1/2 h-1 w-[80%] origin-left rotate-[35deg] bg-white" style={{ boxShadow: `0 0 8px ${special.color}`, animation: "slash 220ms steps(4) both" }} />
                <span aria-hidden className="absolute left-[10%] top-1/2 h-1 w-[80%] origin-left -rotate-[35deg] bg-white" style={{ boxShadow: `0 0 8px ${special.color}`, animation: "slash 220ms steps(4) 120ms both" }} />
              </>
            )}
            {/* the race's flourish */}
            {hurt &&
              BURST.map(([x, y], i) => (
                <span key={i} aria-hidden className="absolute left-1/2 top-1/2 text-[24px]" style={{ ["--x" as string]: `${x}px`, ["--y" as string]: `${y}px`, animation: `burst 700ms steps(8) ${i * 30}ms both` }}>
                  {genesis ? ["✨", "🌟", "🪐"][i % 3] : flourish.emoji}
                </span>
              ))}
          </div>
          {/* slam: a shockwave along the ground */}
          {fx === "slam" && stage === 2 && <span aria-hidden className="absolute bottom-2 right-[14%] h-5 w-24 rounded-[50%] border-4" style={{ borderColor: special.color, animation: "wave 500ms steps(6) forwards" }} />}
        </div>

        {/* the special's name */}
        {(stage === 1 || stage === 2) && (
          <p className={cn("pop-in absolute top-2 font-pixel [text-shadow:2px_2px_0_#000]", flip ? "right-2 text-right" : "left-2", genesis ? "text-[20px]" : "text-[15px]")} style={genesis ? { color: "transparent", backgroundImage: "linear-gradient(90deg,#ffe066,#ff9ee8,#9fd0ff,#9fe870,#ffe066)", WebkitBackgroundClip: "text", backgroundClip: "text", textShadow: "none", filter: "drop-shadow(2px 2px 0 #000)" } : { color: special.color }}>
            {special.icon} {special.name.toUpperCase()}!
          </p>
        )}
        {genesis && stage === 2 && (
          <p className={cn("absolute bottom-1 font-mono text-[11px] text-[#9fe870] [text-shadow:1px_1px_0_#000]", flip ? "right-2" : "left-2")} style={{ animation: "type 600ms steps(24) both", overflow: "hidden", whiteSpace: "nowrap" }}>
            &gt; world.rewrite(&quot;{targetName}&quot;)
          </p>
        )}
        {/* impact */}
        {stage >= 2 && (
          <div aria-live="polite" className={cn("pointer-events-none absolute top-3 text-center", side)}>
            {hit ? (
              <p
                className={cn("dmg-pop font-pixel [text-shadow:2px_2px_0_#000]", rank >= TIER_RANK.mythic ? "text-[34px]" : rank >= TIER_RANK.legendary ? "text-[30px]" : rank >= TIER_RANK.epic ? "text-[26px]" : "text-[22px]")}
                style={genesis ? { color: "transparent", backgroundImage: "linear-gradient(90deg,#ffe066,#ff9ee8,#9fd0ff,#9fe870)", WebkitBackgroundClip: "text", backgroundClip: "text", textShadow: "none", filter: "drop-shadow(2px 2px 0 #000)" } : { color }}
              >
                -{dealt.toLocaleString("en-US")}
              </p>
            ) : (
              <p className="dmg-pop font-pixel text-[22px] text-[#c9c3b6] [text-shadow:2px_2px_0_#000]">MISS</p>
            )}
            {hit && tier && <p className="font-pixel text-[11px] [text-shadow:1px_1px_0_#000]" style={{ color }}>{TIER_BY_ID[tier].label} hit!</p>}
            {hit && <p className="font-pixel text-[11px] [text-shadow:1px_1px_0_#000]" style={{ color: genesis ? "#ffe9a8" : flourish.color }}>{genesis ? "✨ The Creator's will" : `${flourish.emoji} ${flourish.name}`}</p>}
          </div>
        )}
        {killed && stage === 3 && (
          <p className="pop-in absolute inset-x-0 top-[38%] text-center font-pixel text-[24px] text-gold-300 [text-shadow:3px_3px_0_#000]">💀 {genesis ? "UNMADE!" : "YOU KILLED IT!"}</p>
        )}
        <style>{`
          @keyframes bolt { from { transform: translateX(0) } to { transform: translateX(min(46vw, 250px)) } }
          @keyframes boom { from { transform: translate(-50%, -50%) scale(.4); opacity: 1 } to { transform: translate(-50%, -50%) scale(4); opacity: 0 } }
          @keyframes slash { from { transform: scaleX(0) } to { transform: scaleX(1) } }
          @keyframes wave { from { transform: scale(.3); opacity: 1 } to { transform: scale(2.6); opacity: 0 } }
          @keyframes flash { from { opacity: .85 } to { opacity: 0 } }
          @keyframes fadein { from { opacity: 0 } to { opacity: 1 } }
          @keyframes twinkle { from { opacity: .15 } to { opacity: 1 } }
          @keyframes orbit { from { transform: rotate(0deg) translateX(34px) } to { transform: rotate(360deg) translateX(34px) } }
          @keyframes crash { from { transform: translate(0, 0) scale(1) } to { transform: translate(min(56vw, 300px), 40px) scale(1.6); opacity: .2 } }
          @keyframes pillar { 0% { transform: scaleX(0); opacity: 0 } 30% { transform: scaleX(1); opacity: 1 } 100% { transform: scaleX(.6); opacity: .7 } }
          @keyframes type { from { max-width: 0 } to { max-width: 100% } }
          @keyframes glitchy { 0% { filter: hue-rotate(0) } 25% { filter: hue-rotate(90deg) invert(.2); transform: translateX(3px) } 50% { filter: hue-rotate(200deg); transform: translateX(-3px) } 100% { filter: none } }
          .glitch { animation: glitchy 500ms steps(4) both }
          @keyframes hitflash { 0%, 60% { filter: brightness(2.2) saturate(0) } 100% { filter: none } }
          .hit-flash { animation: hitflash 300ms steps(3) }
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
