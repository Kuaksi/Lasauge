"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PaperDoll } from "@/components/game/PaperDoll";
import { PetSprite } from "@/components/game/PetSprite";
import { anchors as LEON } from "@/lib/sprites/leon-anchors";
import { OPEN_DOORS } from "@/lib/sprites/locations";
import { useGame } from "@/components/game/GameContext";
import { Button, cn } from "@/components/ui";
import { playClip } from "@/lib/client/sfx";
import { LasaugeCelebration } from "@/components/game/LasaugeCelebration";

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

/** walkable plaza (scene px) and walking speed */
const WALK = { min: 18, max: 384, speed: 46 };

/**
 * Hero walking: hold ←/→ (or A/D) on PC, or tap the plaza to walk there. Side view while moving,
 * back to the front view when standing still. On phones the camera follows the hero.
 */
function useWalk() {
  const [x, setX] = useState<number>(LEON.heroFeet.x);
  /** the pet trails behind the hero, smoothed in the same animation frame (no CSS transition = no stutter) */
  const [petX, setPetX] = useState<number>(LEON.heroFeet.x - 28);
  const pet = useRef<number>(LEON.heroFeet.x - 28);
  const face = useRef<"left" | "right">("right");
  const [facing, setFacing] = useState<"left" | "right">("right");
  const [moving, setMoving] = useState(false);
  const target = useRef<number | null>(null);
  const keys = useRef({ left: false, right: false });
  const pos = useRef<number>(LEON.heroFeet.x);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.current.left = true;
      else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.current.right = true;
      else return;
      target.current = null;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.current.left = false;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.current.right = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let dir = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0);
      if (!dir && target.current !== null) {
        const d = target.current - pos.current;
        if (Math.abs(d) < 1) target.current = null;
        else dir = Math.sign(d);
      }
      if (dir) {
        pos.current = Math.max(WALK.min, Math.min(WALK.max, pos.current + dir * WALK.speed * dt));
        setX(Math.round(pos.current * 4) / 4);
        setFacing(dir < 0 ? "left" : "right");
        face.current = dir < 0 ? "left" : "right";
      }
      const want = pos.current + (face.current === "right" ? -26 : 26);
      const next = pet.current + (want - pet.current) * Math.min(1, dt * 5);
      if (Math.abs(next - pet.current) > 0.01) {
        pet.current = next;
        setPetX(Math.round(next * 4) / 4);
      }
      setMoving(!!dir);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);
  const walkTo = (sceneX: number) => {
    target.current = Math.max(WALK.min, Math.min(WALK.max, sceneX));
  };
  return { x, petX, facing, moving, walkTo };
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
  const S = isPC && wrapW ? wrapW / SCENE.w : 4;
  /** hero size grows with the scene (whole steps keep pixels crisp) */
  const HS = Math.max(3, Math.round(S * 0.78));
  const walk = useWalk();
  // phones see ~100 scene px: the camera follows the hero (PC shows the whole plaza)
  const camX = isPC ? SCENE.w / 2 : Math.max(48, Math.min(352, walk.x + 12));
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
    <div>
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
          {/* doors into the cathedral, PH Burgers and Cobblestone */}
          {OPEN_DOORS.map((d) => (
            <Link
              key={d.id}
              href={`/town/${d.id}`}
              aria-label={`Enter ${d.label}`}
              className="group absolute block focus-pixel"
              style={{ left: d.rect.x * S, top: d.rect.y * S, width: d.rect.w * S, height: d.rect.h * S }}
            >
              <span className="bob pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-black/55 px-1.5 py-0.5 font-pixel text-[11px] text-white opacity-80 group-hover:opacity-100">🚪 {d.label}</span>
            </Link>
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
          <div className={cn("absolute", walk.moving && "walk-bob")} style={{ left: walk.x * S - 32 * HS, top: LEON.heroFeet.y * S - 61 * HS }}>
            <PaperDoll appearance={hero.appearance} cls={hero.cls} gear={hero.gear} scale={HS} view={walk.moving ? "side" : "front"} facing={walk.facing} label={`${hero.name} in the town square`} />
          </div>
          {hero.pet && (
            <div className="bob absolute" style={{ left: walk.petX * S - 22, top: LEON.heroFeet.y * S - 44 }}>
              <span className={cn("inline-block", walk.facing === "right" && "-scale-x-100")}><PetSprite sprite={hero.pet.sprite} size={44} label={`Your pet ${hero.pet.name}`} /></span>
            </div>
          )}
          {/* wandering cat */}
          <div aria-hidden className="cat-walk absolute" style={{ top: 93 * S - 48, ["--cat-from" as string]: `${130 * S}px`, ["--cat-to" as string]: `${260 * S}px` }} />
        </div>
        <span aria-hidden className="pointer-events-none absolute bottom-1.5 right-2 rounded bg-black/35 px-1.5 py-0.5 font-pixel text-[11px] text-white/85">
          {isPC ? "← → / A D to walk · or click the plaza" : "tap the plaza to walk"}
        </span>
        {burger === "new" && <LasaugeCelebration itemName="PH Burger Hat" />}
        {banner && (
          <div role="status" className="pop-in absolute inset-x-3 top-3 rounded-[10px] bg-k-green px-3 py-2 text-center text-[14px] font-bold text-white shadow-[0_4px_0_#4a9e2a]">
            {banner}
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
          <Link href="/battle"><Button block variant="red" icon="⚔">Battle</Button></Link>
          <Link href="/bag"><Button block variant="wood" icon="🎒">Bag</Button></Link>
        </div>
      </div>
      <style>{`
        .cat-walk { width: 48px; height: 48px; background: url(/sprites/scenes/cat.png) 0 0 / 288px 48px; image-rendering: pixelated;
          animation: cat-frames 0.5s steps(4) infinite, cat-path 22s linear infinite; }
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
