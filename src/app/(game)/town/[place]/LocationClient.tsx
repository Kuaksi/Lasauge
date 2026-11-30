"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LasaugeCelebration } from "@/components/game/LasaugeCelebration";
import { PaperDoll } from "@/components/game/PaperDoll";
import { useGame } from "@/components/game/GameContext";
import type { SecretId } from "@/lib/game/secrets";
import { playClip, playLoot } from "@/lib/client/sfx";
import { LOCATIONS, type LocationDef } from "@/lib/sprites/locations";

/** A place you walked into from the town square. Some of them hide a LASAUGE! item… */
export function LocationClient({ place }: { place: LocationDef["id"] }) {
  const loc = LOCATIONS[place];
  const { hero, refresh } = useGame();
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [found, setFound] = useState<{ name: string } | null>(null);
  const [had, setHad] = useState<string | null>(null);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const S = w ? w / loc.w : 4;
  // hero drawn at the scene's own scale so it never hides the secrets
  const HS = Math.max(2, Math.round(S));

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
    <div className="space-y-3 pb-6">
      <div ref={wrap} className="pixelated relative w-full overflow-hidden bg-[#2a2434] lg:left-1/2 lg:w-[calc(100vw-13rem-3rem)] lg:-translate-x-1/2 lg:rounded-[10px]" style={{ height: loc.h * S, backgroundImage: `url(/sprites/scenes/${loc.scene}.png)`, backgroundSize: "100% 100%" }}>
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
          return <span className="pop-in pointer-events-none absolute font-pixel text-[13px] text-white [text-shadow:2px_2px_0_#000]" style={{ left: s.rect.x * S - 20, top: s.rect.y * S - 22 }}>Already yours ✓</span>;
        })()}
        <div className="pointer-events-none absolute" style={{ left: loc.heroFeet.x * S - 32 * HS, top: loc.heroFeet.y * S - 61 * HS }}>
          <PaperDoll appearance={hero.appearance} cls={hero.cls} gear={hero.gear} scale={HS} label={`${hero.name} in ${loc.name}`} />
        </div>
        <Link href="/hub" className="btn-pixel absolute left-2 top-2 flex h-10 items-center bg-night-700 px-3 font-pixel text-[14px] text-[#f4ecd8]">← Town</Link>
      </div>
      <div className="px-3 lg:px-0">
        <h1 className="font-pixel text-[22px] text-gold-300">{loc.name}</h1>
        <p className="text-[14px] text-[#c9c3b6]">{loc.blurb}</p>
      </div>
      {found && <LasaugeCelebration itemName={found.name} />}
    </div>
  );
}

