"use client";
import { BLESSING_INFO } from "@/lib/game/blessings";
import Link from "next/link";
import { CLASSES } from "@/lib/character/classes";
import { StatBar } from "@/components/ui";
import { Countdown } from "./Countdown";
import { useGame } from "./GameContext";
import { PaperDoll } from "./PaperDoll";

export function Hud() {
  const { hero, fetchedAt, refresh } = useGame();
  return (
    <header className="sticky top-0 z-40 border-b-4 border-[#1d2224] bg-gradient-to-b from-[#3d484c] to-[#323b3e] px-2 pb-2 pt-2 shadow-[0_3px_0_#1d2224]">
      <div className="flex items-center gap-2">
        <Link href="/hero" aria-label="Your hero" className="relative h-[52px] w-[52px] shrink-0 overflow-hidden border-[3px] border-[#1d2224] bg-[#323b3e] focus-pixel">
          <div className="absolute -left-[72px] -top-[113px]">
            <PaperDoll appearance={hero.appearance} cls={hero.cls} gear={hero.gear} scale={3} animate={false} label={hero.name} />
          </div>
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5">
            <span className="truncate font-pixel text-[15px] text-gold-300">{hero.name}</span>
            <span className="font-pixel text-[12px] text-[#dde5e8]" title={CLASSES[hero.cls].name}>
              {CLASSES[hero.cls].icon} Lv {hero.level}
            </span>
          </div>
          <StatBar kind="xp" value={hero.xp} max={hero.xpToNext || 1} label="Experience" className="mt-1" />
        </div>
        <Link href="/mail" aria-label={hero.mailUnread ? `Mail, ${hero.mailUnread} new` : "Mail"} className="btn-pixel relative flex h-9 w-9 items-center justify-center bg-night-700 text-[16px]">
          {hero.mailUnread ? "📬" : "📪"}
          {hero.mailUnread > 0 && <span className="absolute -right-1.5 -top-1.5 min-w-4 animate-pulse border-2 border-[#1d2224] bg-[#d6453c] px-0.5 text-center font-pixel text-[10px] leading-3 text-white">{hero.mailUnread}</span>}
        </Link>
        <Link href="/settings" aria-label="Settings" className="btn-pixel flex h-9 w-9 items-center justify-center bg-night-700 text-[16px]">⚙</Link>
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-1 font-pixel text-[12px] text-[#f4ecd8]">
        <span title="Gold">🪙 {hero.gold}</span>
        <span title="Essence" className="text-essence">💠 {hero.essence}</span>
        <span title="Daily streak">🔥 {hero.streak}</span>
        {hero.blessings.map((b) => (
          <span key={b.kind} title={`${BLESSING_INFO[b.kind].name}: +${Math.round(b.pct * 100)}% ${BLESSING_INFO[b.kind].what} today`} className="text-[#ffe066]">
            {BLESSING_INFO[b.kind].icon}+{Math.round(b.pct * 100)}%
          </span>
        ))}
        <span title="Battle stamina" className="text-[#8fc3ff]">⚡ {hero.stamina.remaining}/{hero.stamina.max}</span>
        <span className="text-[#c9c3b6]" title="New quests in">
          ⏳ <Countdown msUntil={hero.msUntilReset} fetchedAt={fetchedAt} onDone={() => setTimeout(refresh, 1500)} />
        </span>
      </div>
    </header>
  );
}
