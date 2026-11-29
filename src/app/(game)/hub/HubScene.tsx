"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PaperDoll } from "@/components/game/PaperDoll";
import { PetSprite } from "@/components/game/PetSprite";
import { TorchFlame } from "@/components/game/TorchFlame";
import { useGame } from "@/components/game/GameContext";
import { Button, Panel } from "@/components/ui";
import { startMusic, stopMusic } from "@/lib/client/sfx";

const S = 4; // scene scale
const SCENE_H = 380;
const OFFSET_Y = -(160 * S - SCENE_H); // show the bottom of the 640px scene

export function HubScene({ emailVerified }: { emailVerified: boolean }) {
  const { hero } = useGame();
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
      <div
        className="pixelated relative w-full overflow-hidden"
        style={{ height: SCENE_H, backgroundImage: "url(/sprites/scenes/town-square.png)", backgroundSize: `${96 * S}px ${160 * S}px`, backgroundPosition: `center ${OFFSET_Y}px`, backgroundColor: "#12101f" }}
      >
        <div className="absolute left-1/2 top-0 h-full w-[384px] -translate-x-1/2">
          <TorchFlame x={11 * S} y={102 * S + OFFSET_Y} scale={3} />
          <TorchFlame x={53 * S} y={102 * S + OFFSET_Y} scale={3} />
          {/* quest board hotspot */}
          <Link
            href="/quest"
            aria-label={questLabel}
            className="absolute block focus-pixel"
            style={{ left: 62 * S, top: 96 * S + OFFSET_Y, width: 32 * S, height: 32 * S }}
          >
            {!hero.quest.finished && (
              <span className="bob absolute -top-9 left-1/2 -translate-x-1/2 border-[3px] border-[#140d08] bg-gold-400 px-2 py-0.5 font-pixel text-[14px] text-ink">!</span>
            )}
          </Link>
          {/* hero */}
          <div className="absolute" style={{ left: 94, top: 128 * S + OFFSET_Y - 61 * 3 }}>
            <PaperDoll appearance={hero.appearance} cls={hero.cls} gear={hero.gear} scale={3} label={`${hero.name} idling in the town square`} />
          </div>
          {hero.pet && (
            <div className="bob absolute" style={{ left: 60, top: 128 * S + OFFSET_Y - 46 }}>
              <span className="inline-block -scale-x-100"><PetSprite sprite={hero.pet.sprite} size={44} label={`Your pet ${hero.pet.name}`} /></span>
            </div>
          )}
          {/* wandering cat */}
          <div aria-hidden className="cat-walk absolute" style={{ top: 140 * S + OFFSET_Y - 48 }} />
        </div>
        {banner && (
          <div role="status" className="pop-in absolute inset-x-3 top-3 border-[3px] border-[#140d08] bg-[#2f7a3a] px-3 py-2 text-center text-[14px] text-white">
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
        {!emailVerified && (
          <Panel variant="stone">
            <p className="text-[14px]">
              ✉ Verify your email so your daily runs count on the leaderboards. <Link href="/settings" className="text-gold-300 underline">Settings</Link>
            </p>
          </Panel>
        )}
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
          0% { left: -40px; transform: scaleX(1); } 45% { left: 380px; transform: scaleX(1); }
          50% { left: 380px; transform: scaleX(-1); } 95% { left: -40px; transform: scaleX(-1); } 100% { left: -40px; transform: scaleX(1); }
        }
      `}</style>
    </div>
  );
}
