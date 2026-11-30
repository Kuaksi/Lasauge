"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Panel, cn } from "@/components/ui";
import { BackToBattle } from "@/components/game/BackToBattle";

interface MapData {
  highestStage: number;
  stamina: { max: number; remaining: number };
  power: number;
  zones: {
    id: number;
    name: string;
    tagline: string;
    bg: string;
    boss: string;
    stages: { id: number; name: string; isBoss: boolean; cleared: boolean; unlocked: boolean; recommendedPower: number; enemies: { name: string; sprite: string }[] }[];
  }[];
}

const ZONE_SKY: Record<string, string> = {
  plains: "from-[#7ec8ff] to-[#c9f0a0]",
  forest: "from-[#3a2a5e] to-[#3f7a4a]",
  caverns: "from-[#14121f] to-[#2a4a66]",
  ruins: "from-[#5a3a4a] to-[#a08a6a]",
  citadel: "from-[#1a0a1e] to-[#5a1a2e]",
};

export function BattleMapClient() {
  const [data, setData] = useState<MapData | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/battle/map", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => alive && setData(d as MapData));
    return () => {
      alive = false;
    };
  }, []);
  if (!data) return <p className="p-6 text-center font-pixel text-gold-300">Unfolding the map…</p>;
  const next = data.highestStage + 1;
  return (
    <div className="space-y-4 px-3 pb-6 pt-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0 lg:px-0">
      <BackToBattle className="lg:col-span-2" />
      <div className="flex items-center justify-between font-pixel text-[13px] lg:col-span-2">
        <span>⭐ Power <b className="text-gold-300">{data.power}</b></span>
        <span className="text-[#8fc3ff]">⚡ {data.stamina.remaining}/{data.stamina.max} attempts</span>
      </div>
      {data.zones.map((z) => {
        const locked = !z.stages[0].unlocked;
        return (
          <section key={z.id} aria-label={z.name} className={cn("overflow-hidden rounded-[8px] border-4 border-[#1d2224]", locked && "opacity-60 grayscale")}>
            <div className={cn("relative bg-gradient-to-b px-3 pb-2 pt-2", ZONE_SKY[z.bg])}>
              <h2 className="font-pixel text-[18px] text-white [text-shadow:2px_2px_0_#1d2224]">{z.id}. {z.name}</h2>
              <p className="text-[12px] text-white/90 [text-shadow:1px_1px_0_#1d2224]">{z.tagline}</p>
              {/* stage path */}
              <ol className="relative mt-3 grid grid-cols-5 gap-y-3">
                {z.stages.map((s, i) => {
                  const isNext = s.id === next;
                  const row = Math.floor(i / 5);
                  const col = row % 2 === 0 ? i % 5 : 4 - (i % 5); // snake path
                  return (
                    <li key={s.id} style={{ gridColumnStart: col + 1, gridRowStart: row + 1 }} className="flex justify-center">
                      {s.unlocked ? (
                        <Link
                          href={`/battle/${s.id}`}
                          aria-label={`${s.name}${s.cleared ? ", cleared" : ""}${s.isBoss ? ", boss" : ""}, recommended power ${s.recommendedPower}`}
                          className={cn(
                            "relative flex items-center justify-center border-[3px] border-[#1d2224] font-pixel text-white shadow-[0_3px_0_#1d2224] focus-pixel",
                            s.isBoss ? "h-14 w-14 rounded-[10px] bg-[#9b2c2c] text-[11px]" : "h-11 w-11 rounded-full text-[14px]",
                            !s.isBoss && (s.cleared ? "bg-[#3d9e4a]" : "bg-[#3a6fc9]"),
                            isNext && "animate-pulse outline-3 outline-gold-300",
                          )}
                        >
                          <span aria-hidden className={cn("pixelated block", s.isBoss ? "h-12 w-12" : "h-9 w-9")} style={{ backgroundImage: `url(/sprites/monsters/${s.enemies[0].sprite}.png)`, backgroundSize: s.isBoss ? "192px 48px" : "144px 36px", backgroundPosition: "0 0" }} />
                          {!s.isBoss && <span className="absolute -bottom-1 -left-1 rounded-sm bg-[#1d2224] px-0.5 text-[9px] leading-3">{s.id}</span>}
                          {s.cleared && <span className="absolute -right-1 -top-1 text-[12px]" aria-hidden>⭐</span>}
                        </Link>
                      ) : (
                        <span aria-label={`Stage ${s.id}, locked`} className={cn("flex items-center justify-center rounded-full border-[3px] border-[#1d2224] bg-[#3a3448] font-pixel text-[12px] text-[#8f87a3]", s.isBoss ? "h-14 w-14" : "h-11 w-11")}>🔒</span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
            <div className="bg-[#323b3e] px-3 py-1.5 text-[12px] text-[#d8cdb4]">👑 Boss: <b className="text-[#ff8f8f]">{z.boss}</b></div>
          </section>
        );
      })}
      <Panel variant="stone">
        <p className="text-[13px]">Each attempt costs 1 stamina (a loss refunds half). Stamina refills at midnight Eastern, +1 for every 100 trivia points today.</p>
      </Panel>
    </div>
  );
}
