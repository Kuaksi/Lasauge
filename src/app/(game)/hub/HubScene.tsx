"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { PaperDoll } from "@/components/game/PaperDoll";
import { PetSprite } from "@/components/game/PetSprite";
import { anchors as LEON } from "@/lib/sprites/leon-anchors";
import { useGame } from "@/components/game/GameContext";
import { Button } from "@/components/ui";
import { startMusic, stopMusic } from "@/lib/client/sfx";

/** scene size in pixels and the x the view centres on (just right of the cathedral, so phones see the shop + quest board) */
const SCENE = { w: 400, h: 96, focusX: 212 };
/** PC (3×): centre the whole scene */
const focusFor = (S: number) => (S === 3 ? 200 : SCENE.focusX);

/** scene scale: 4× on phones; 3× on PC so the whole plaza (incl. the Cobblestone archway) fits */
function useSceneScale() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(min-width: 1024px)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => (window.matchMedia("(min-width: 1024px)").matches ? 3 : 4),
    () => 4,
  );
}

export function HubScene() {
  const { hero } = useGame();
  const S = useSceneScale();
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

  useEffect(() => {
    const start = () => startMusic("hub");
    window.addEventListener("pointerdown", start, { once: true });
    return () => {
      window.removeEventListener("pointerdown", start);
      stopMusic();
    };
  }, []);

  const questLabel = hero.quest.finished ? "See today's results" : hero.quest.started ? "Continue Daily Quest" : "Start Daily Quest";

  return (
    <div>
      {/* León, Nicaragua town square: a 400×96 hand-drawn scene shown ×4 and centred just right of the cathedral */}
      <div className="pixelated relative w-full overflow-hidden bg-[#7ec3e6]" style={{ height: SCENE.h * S }}>
        <div
          className="absolute top-0"
          style={{ left: `calc(50% - ${focusFor(S) * S}px)`, width: SCENE.w * S, height: SCENE.h * S, backgroundImage: "url(/sprites/scenes/leon.png)", backgroundSize: "100% 100%", imageRendering: "pixelated" }}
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
          {/* hero (front view), feet on the plaza */}
          <div className="absolute" style={{ left: LEON.heroFeet.x * S - 32 * 3, top: LEON.heroFeet.y * S - 61 * 3 }}>
            <PaperDoll appearance={hero.appearance} cls={hero.cls} gear={hero.gear} scale={3} label={`${hero.name} in the town square`} />
          </div>
          {hero.pet && (
            <div className="bob absolute" style={{ left: LEON.heroFeet.x * S - 120, top: LEON.heroFeet.y * S - 44 }}>
              <span className="inline-block -scale-x-100"><PetSprite sprite={hero.pet.sprite} size={44} label={`Your pet ${hero.pet.name}`} /></span>
            </div>
          )}
          {/* wandering cat */}
          <div aria-hidden className="cat-walk absolute" style={{ top: 93 * S - 48, ["--cat-from" as string]: `${130 * S}px`, ["--cat-to" as string]: `${260 * S}px` }} />
        </div>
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
        @keyframes cat-frames { from { background-position-x: 0; } to { background-position-x: -192px; } }
        @keyframes cat-path {
          0% { left: var(--cat-from); transform: scaleX(1); } 45% { left: var(--cat-to); transform: scaleX(1); }
          50% { left: var(--cat-to); transform: scaleX(-1); } 95% { left: var(--cat-from); transform: scaleX(-1); } 100% { left: var(--cat-from); transform: scaleX(1); }
        }
      `}</style>
    </div>
  );
}
