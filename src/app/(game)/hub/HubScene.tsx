"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { PaperDoll } from "@/components/game/PaperDoll";
import { useWalk } from "@/components/game/useWalk";
import { fillScale, useViewportHeight } from "@/components/game/useViewport";
import { PetSprite } from "@/components/game/PetSprite";
import { anchors as LEON } from "@/lib/sprites/leon-anchors";
import { OPEN_DOORS } from "@/lib/sprites/locations";
import { useGame } from "@/components/game/GameContext";
import { Button, cn } from "@/components/ui";
import { playClip } from "@/lib/client/sfx";
import { LasaugeCelebration } from "@/components/game/LasaugeCelebration";
import { TITLE_SECRETS } from "@/lib/game/secrets";
import { play } from "@/lib/client/sfx";

/** scene size in pixels and the x the view centres on (just right of the cathedral, so phones see the shop + quest board) */
const SCENE = { w: 400, h: 96, focusX: 212 };

/** PC (lg+): the whole plaza is scaled to fill the page width; phones: 4× with a camera that follows the hero */
function useIsPC() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(min-width: 1024px)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => false,
  );
}


/** the burger on the PH Burgers sign (scene px) — a secret */
const SECRET_BURGER = { x: 239, y: 43, w: 11, h: 11 };

export function HubScene() {
  const { hero, refresh } = useGame();
  const [burger, setBurger] = useState<"new" | "had" | null>(null);
  async function secretBurger() {
    playClip("ph-burger", 0.6);
    const res = await fetch("/api/secret/burger", { method: "POST" });
    if (!res.ok) return;
    const data = (await res.json()) as { item: { name: string } | null };
    setBurger(data.item ? "new" : "had");
    if (data.item) void refresh();
    setTimeout(() => setBurger((b) => (b === "had" ? null : b)), 2500);
  }
  // 🦶 shh: tap the cat 3 times
  const catTaps = useRef<number[]>([]);
  const [foot, setFoot] = useState<{ isNew: boolean } | null>(null);
  async function tapCat() {
    const now = Date.now();
    catTaps.current = [...catTaps.current.filter((t) => now - t < 2500), now];
    if (catTaps.current.length < 3) return;
    catTaps.current = [];
    play("hit");
    setFoot({ isNew: false });
    const res = await fetch("/api/secret/foot", { method: "POST" });
    if (!res.ok) return;
    const data = (await res.json()) as { isNew: boolean };
    setFoot({ isNew: data.isNew });
    if (data.isNew) void refresh();
  }
  const isPC = useIsPC();
  const wrap = useRef<HTMLDivElement>(null);
  const [wrapW, setWrapW] = useState(0);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWrapW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const vh = useViewportHeight();
  // PC: the whole plaza fits the page width; phones: the plaza fills the screen height (buttons stay visible)
  const S = isPC && wrapW ? wrapW / SCENE.w : fillScale(vh, SCENE.h, 170, 4, 5.5);
  /** hero size grows with the scene (whole steps keep pixels crisp) */
  const HS = Math.max(3, Math.round(S * 0.78));
  /** pet size grows with the scene too */
  const PS = Math.round(11 * S);
  const walk = useWalk({ start: LEON.heroFeet.x, min: 18, max: 384 });
  // phones see ~100 scene px: the camera follows the hero (PC shows the whole plaza)
  const half = wrapW ? wrapW / (2 * S) : 48;
  const camX = isPC ? SCENE.w / 2 : Math.max(half, Math.min(SCENE.w - half, walk.x + 12));
  const params = useSearchParams();
  const [dismissed, setDismissed] = useState(false);
  const banner = dismissed
    ? null
    : params.get("welcome")
      ? `Welcome to the town square, ${hero.name}!`
      : params.get("verified")
        ? "Email verified — your runs now count on the leaderboards!"
        : null;
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setDismissed(true), 5000);
    return () => clearTimeout(t);
  }, [banner]);


  const questLabel = hero.quest.finished ? "See today's results" : hero.quest.started ? "Continue Daily Quest" : "Start Daily Quest";

  return (
    <div className="flex min-h-[calc(100dvh-170px)] flex-col justify-center lg:min-h-0 lg:justify-start">
      {/* León, Nicaragua town square: a 400×96 hand-drawn scene shown ×4 and centred just right of the cathedral */}
      <div ref={wrap} className="pixelated relative w-full overflow-hidden bg-[#7ec3e6] lg:left-1/2 lg:w-[calc(100vw-13rem-3rem)] lg:-translate-x-1/2 lg:rounded-[10px]" style={{ height: SCENE.h * S }}>
        <div
          className="absolute top-0"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const sy = (e.clientY - rect.top) / S;
            if (sy > 66 && !(e.target as HTMLElement).closest("a")) walk.walkTo((e.clientX - rect.left) / S);
          }}
          style={{ left: `calc(50% - ${camX * S}px)`, transition: isPC ? undefined : "left 120ms linear", width: SCENE.w * S, height: SCENE.h * S, backgroundImage: "url(/sprites/scenes/leon.png)", backgroundSize: "100% 100%", imageRendering: "pixelated" }}
        >
          {LEON.lamps.map((l, i) => (
            <div key={i} aria-hidden className="pointer-events-none absolute rounded-full" style={{ left: l.x * S - 28, top: l.y * S - 28, width: 56, height: 56, background: "radial-gradient(circle, rgba(255,214,120,0.45), transparent 65%)", animation: "torch 1.2s steps(3) infinite" }} />
          ))}
          {/* quest board hotspot */}
          <Link
            href="/quest"
            aria-label={questLabel}
            className="absolute block focus-pixel"
            style={{ left: LEON.questBoard.x * S, top: LEON.questBoard.y * S, width: LEON.questBoard.w * S, height: LEON.questBoard.h * S }}
          >
            {!hero.quest.finished && (
              <span className="bob absolute -top-9 left-1/2 -translate-x-1/2 rounded-md bg-k-yellow px-2 py-0.5 font-pixel text-[14px] text-ink shadow-[0_3px_0_#d9a400]">!</span>
            )}
          </Link>
          {/* secret doors into the cathedral, PH Burgers and Cobblestone — no hints, just click a door */}
          {OPEN_DOORS.map((d) => (
            <Link
              key={d.id}
              href={`/town/${d.id}`}
              aria-label="Door"
              className="absolute block cursor-default"
              style={{ left: d.rect.x * S, top: d.rect.y * S, width: d.rect.w * S, height: d.rect.h * S }}
            />
          ))}
          {/* 🍔 shh */}
          <button
            type="button"
            aria-label="PH Burgers sign"
            onClick={(e) => { e.stopPropagation(); void secretBurger(); }}
            className="absolute block cursor-default"
            style={{ left: SECRET_BURGER.x * S, top: SECRET_BURGER.y * S, width: SECRET_BURGER.w * S, height: SECRET_BURGER.h * S }}
          />
          {burger === "had" && (
            <span className="pop-in pointer-events-none absolute font-pixel text-[13px] text-white [text-shadow:2px_2px_0_#000]" style={{ left: SECRET_BURGER.x * S - 20, top: SECRET_BURGER.y * S - 24 }}>🍔 Still delicious.</span>
          )}
          {/* hero (front view), feet on the plaza */}
          <div className={cn("pointer-events-none absolute", walk.moving && "walk-bob")} style={{ left: walk.x * S - 32 * HS, top: LEON.heroFeet.y * S - 61 * HS }}>
            <PaperDoll appearance={hero.appearance} cls={hero.cls} gear={hero.gear} scale={HS} view={walk.moving ? "side" : "front"} facing={walk.facing} label={`${hero.name} in the town square`} />
          </div>
          {hero.pet && (
            <div className="bob pointer-events-none absolute" style={{ left: walk.petX * S - PS / 2, top: LEON.heroFeet.y * S - PS }}>
              <span className={cn("inline-block", walk.facing === "right" && "-scale-x-100")}><PetSprite sprite={hero.pet.sprite} size={PS} label={`Your pet ${hero.pet.name}`} /></span>
            </div>
          )}
          {/* wandering cat */}
          <div aria-hidden onClick={(e) => { e.stopPropagation(); void tapCat(); }} className="cat-walk absolute cursor-default" style={{ top: 93 * S - 48, ["--cat-from" as string]: `${130 * S}px`, ["--cat-to" as string]: `${260 * S}px` }} />
        </div>
        <span aria-hidden className="pointer-events-none absolute bottom-1.5 right-2 rounded bg-black/35 px-1.5 py-0.5 font-pixel text-[11px] text-white/85">
          {isPC ? "← → / A D to walk · or click the plaza" : "tap the plaza to walk"}
        </span>
        {burger === "new" && <LasaugeCelebration itemName="PH Burger Hat" />}
        {foot && createPortal(
          <button type="button" aria-label="Close" onClick={() => setFoot(null)} className="fixed inset-0 z-[150] flex flex-col items-center justify-center gap-3 bg-black/70 p-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={TITLE_SECRETS.foot.image} alt="Bryan's Foot" className="foot-pop w-[min(70vw,320px)] rounded-[12px] border-4 border-[#1d2224] shadow-[0_6px_0_#1d2224]" />
            <span className="font-pixel text-[22px] text-gold-300 [text-shadow:2px_2px_0_#000]">🦶 You found Bryan&apos;s Foot!</span>
            <span className="font-pixel text-[13px] text-white">{foot.isNew ? "New title unlocked: “Bryan’s Foot”" : "Tap anywhere to close"}</span>
          </button>,
          document.body,
        )}
        {banner && (
          <div role="status" className="pop-in absolute inset-x-3 top-3 flex items-center gap-2 rounded-[10px] bg-k-green py-2 pl-3 pr-1.5 text-[14px] font-bold text-white shadow-[0_4px_0_#4a9e2a]">
            <span className="flex-1 text-center">{banner}</span>
            <button type="button" aria-label="Dismiss" onClick={() => setDismissed(true)} className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-black/25 text-[14px] leading-none">✕</button>
          </div>
        )}
      </div>

      <div className="space-y-4 px-3 pt-4">
        <Link href="/quest" className="block">
          <Button size="lg" block variant={hero.quest.finished ? "wood" : "gold"} icon="📜">
            {questLabel}
          </Button>
        </Link>
        <div className="grid grid-cols-2 gap-3">
          <Link href="/fight"><Button block variant="red" icon="⚔">Battle</Button></Link>
          <Link href="/ranks"><Button block variant="wood" icon="🏆">Leaderboard</Button></Link>
        </div>
      </div>
      <style>{`
        .cat-walk { width: 48px; height: 48px; background: url(/sprites/scenes/cat.png) 0 0 / 288px 48px; image-rendering: pixelated;
          animation: cat-frames 0.5s steps(4) infinite, cat-path 22s linear infinite; }
        .foot-pop { animation: foot-pop 0.55s cubic-bezier(.2,1.6,.4,1) both, foot-wiggle 0.9s ease-in-out 0.55s infinite; }
        @keyframes foot-pop { from { transform: scale(0) rotate(-40deg); } to { transform: scale(1) rotate(0); } }
        @keyframes foot-wiggle { 0%, 100% { transform: rotate(-4deg); } 50% { transform: rotate(4deg); } }
        .walk-bob { animation: walk-bob 0.32s steps(2) infinite; }
        @keyframes walk-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        @keyframes cat-frames { from { background-position-x: 0; } to { background-position-x: -192px; } }
        @keyframes cat-path {
          0% { left: var(--cat-from); transform: scaleX(1); } 45% { left: var(--cat-to); transform: scaleX(1); }
          50% { left: var(--cat-to); transform: scaleX(-1); } 95% { left: var(--cat-from); transform: scaleX(-1); } 100% { left: var(--cat-from); transform: scaleX(1); }
        }
      `}</style>
    </div>
  );
}
