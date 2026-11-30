"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LasaugeCelebration } from "@/components/game/LasaugeCelebration";
import { PaperDoll } from "@/components/game/PaperDoll";
import { useGame } from "@/components/game/GameContext";
import { fillScale, useViewportHeight } from "@/components/game/useViewport";
import { useWalk } from "@/components/game/useWalk";
import { cn } from "@/components/ui";
import type { SecretId } from "@/lib/game/secrets";
import { playClip, playLoot } from "@/lib/client/sfx";
import { LOCATIONS, type LocationDef } from "@/lib/sprites/locations";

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

/**
 * A place you walked into from the town square. On PC the whole room fits the page; on phones it fills the
 * screen and the camera follows you — tap the floor to walk. Some rooms hide a LASAUGE! item…
 */
export function LocationClient({ place }: { place: LocationDef["id"] }) {
  const loc = LOCATIONS[place];
  const { hero, refresh } = useGame();
  const isPC = useIsPC();
  const vh = useViewportHeight();
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [found, setFound] = useState<{ name: string } | null>(null);
  const [had, setHad] = useState<string | null>(null);
  const walk = useWalk({ start: loc.heroFeet.x, min: 12, max: loc.w - 12, speed: 40 });
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const S = isPC ? (w ? w / loc.w : 4) : fillScale(vh, loc.h, 70, 4, 5);
  // hero drawn a touch smaller than the room so it never hides the secrets
  const HS = Math.max(2, Math.round(S * 0.8));
  const half = w ? w / (2 * S) : loc.w / 2;
  const camX = isPC || half * 2 >= loc.w ? loc.w / 2 : Math.max(half, Math.min(loc.w - half, walk.x));

  async function claim(id: SecretId) {
    if (id === "burger") playClip("ph-burger", 0.6);
    else if (id === "golf") playClip("golf-club", 0.6);
    else if (id === "ring") playClip("ring", 0.6);
    else if (id === "sauce") playClip("sauce", 0.6);
    else if (id === "flag") playClip("flag", 0.6);
    else playLoot("rare");
    const r = await fetch(`/api/secret/${id}`, { method: "POST" });
    if (!r.ok) return;
    const d = (await r.json()) as { item: { name: string } | null };
    if (d.item) {
      setFound({ name: d.item.name });
      void refresh();
    } else {
      setHad(id);
      setTimeout(() => setHad(null), 2200);
    }
  }

  return (
    <div className="flex min-h-[calc(100dvh-170px)] flex-col justify-center gap-3 pb-6 lg:min-h-0 lg:justify-start">
      <div ref={wrap} className="pixelated relative w-full overflow-hidden bg-[#2a2434] lg:left-1/2 lg:w-[calc(100vw-13rem-3rem)] lg:-translate-x-1/2 lg:rounded-[10px]" style={{ height: loc.h * S }}>
        <div
          className="absolute top-0"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            if ((e.target as HTMLElement).closest("button,a")) return;
            if ((e.clientY - rect.top) / S > loc.heroFeet.y - 30) walk.walkTo((e.clientX - rect.left) / S);
          }}
          style={{ left: `calc(50% - ${camX * S}px)`, transition: isPC ? undefined : "left 120ms linear", width: loc.w * S, height: loc.h * S, backgroundImage: `url(/sprites/scenes/${loc.scene}.png)`, backgroundSize: "100% 100%", imageRendering: "pixelated" }}
        >
          {loc.secrets.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-label="Something here"
              onClick={() => void claim(s.id)}
              className="absolute block cursor-default"
              style={{ left: s.rect.x * S, top: s.rect.y * S, width: s.rect.w * S, height: s.rect.h * S }}
            />
          ))}
          {had && (() => {
            const s = loc.secrets.find((x) => x.id === had)!;
            return <span className="pop-in pointer-events-none absolute whitespace-nowrap font-pixel text-[13px] text-white [text-shadow:2px_2px_0_#000]" style={{ left: s.rect.x * S - 20, top: s.rect.y * S - 22 }}>Already yours ✓</span>;
          })()}
          <div className={cn("pointer-events-none absolute", walk.moving && "walk-bob")} style={{ left: walk.x * S - 32 * HS, top: loc.heroFeet.y * S - 61 * HS }}>
            <PaperDoll appearance={hero.appearance} cls={hero.cls} gear={hero.gear} scale={HS} view={walk.moving ? "side" : "front"} facing={walk.facing} label={`${hero.name} in ${loc.name}`} />
          </div>
        </div>
        <Link href="/hub" className="btn-pixel absolute left-2 top-2 flex h-10 items-center bg-night-700 px-3 font-pixel text-[14px] text-[#f4ecd8]">← Town</Link>
        <span aria-hidden className="pointer-events-none absolute bottom-1.5 right-2 rounded bg-black/35 px-1.5 py-0.5 font-pixel text-[11px] text-white/85">
          {isPC ? "← → / A D to walk" : "tap the floor to walk"}
        </span>
      </div>
      <div className="px-3 text-center lg:px-0 lg:text-left">
        <h1 className="font-pixel text-[22px] text-gold-300">{loc.name}</h1>
        <p className="text-[14px] text-[#c9c3b6]">{loc.blurb}</p>
      </div>
      {found && <LasaugeCelebration itemName={found.name} />}
    </div>
  );
}
