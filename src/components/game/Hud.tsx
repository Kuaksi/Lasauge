"use client";
import { BLESSING_INFO } from "@/lib/game/blessings";
import Link from "next/link";
import { useState } from "react";
import { CLASSES } from "@/lib/character/classes";
import { StatBar } from "@/components/ui";
import { Countdown } from "./Countdown";
import { useGame } from "./GameContext";
import { PaperDoll } from "./PaperDoll";

/** Top bar: who you are, and the 3 numbers you spend (gold, Essence, stamina). The rest is one tap away under the 🔥 streak button. */
export function Hud() {
  const { hero, fetchedAt, refresh } = useGame();
  const [today, setToday] = useState(false);
  // the reset countdown also refreshes the hero at midnight, so it keeps ticking while the panel is closed
  const countdown = <Countdown msUntil={hero.msUntilReset} fetchedAt={fetchedAt} onDone={() => setTimeout(refresh, 1500)} />;
  const xpPct = hero.xpToNext ? Math.floor((hero.xp / hero.xpToNext) * 100) : 0;
  return (
    <header className={`sticky top-0 ${today ? "z-[2000]" : "z-40"} border-b-4 border-[#1d2224] bg-gradient-to-b from-[#3d484c] to-[#323b3e] px-2 pb-2 pt-2 shadow-[0_3px_0_#1d2224]`}>
      <div className="flex items-center gap-2">
        <Link href="/hero" aria-label="Your hero" className="relative h-[52px] w-[52px] shrink-0 overflow-hidden border-[3px] border-[#1d2224] bg-[#323b3e] focus-pixel">
          <div className="absolute -left-[72px] -top-[104px]">
            <PaperDoll appearance={hero.appearance} cls={hero.cls} gear={hero.gear} scale={3} animate={false} label={hero.name} />
          </div>
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5">
            <span className="truncate font-pixel text-[15px] text-gold-300">{hero.name}</span>
            <span className="shrink-0 font-pixel text-[12px] text-[#dde5e8]" title={CLASSES[hero.cls].name}>
              {CLASSES[hero.cls].icon} Lv {hero.level}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1.5" title={`${hero.xp} / ${hero.xpToNext} XP to level ${hero.level + 1}`}>
            <StatBar kind="xp" value={hero.xp} max={hero.xpToNext || 1} label="Experience" showText={false} className="flex-1" />
            <span className="shrink-0 font-pixel text-[10px] text-[#c9c3b6]">{xpPct}%</span>
          </div>
        </div>
        <Link href="/mail" aria-label={hero.mailUnread ? `Mail, ${hero.mailUnread} new` : "Mail"} className="btn-pixel relative flex h-9 w-9 shrink-0 items-center justify-center bg-night-700 text-[16px]">
          {hero.mailUnread ? "📬" : "📪"}
          {hero.mailUnread > 0 && <span className="absolute -right-1.5 -top-1.5 min-w-4 animate-pulse border-2 border-[#1d2224] bg-[#d6453c] px-0.5 text-center font-pixel text-[10px] leading-3 text-white">{hero.mailUnread}</span>}
        </Link>
      </div>

      <div className="mt-1.5 flex items-center gap-1.5 font-pixel text-[13px] text-[#f4ecd8]">
        <span title="Gold" className="flex-1 whitespace-nowrap rounded bg-black/20 px-2 py-0.5">🪙 {hero.gold}</span>
        <span title="Essence" className="flex-1 whitespace-nowrap rounded bg-black/20 px-2 py-0.5 text-essence">💠 {hero.essence}</span>
        <span title="Battle stamina" className="flex-1 whitespace-nowrap rounded bg-black/20 px-2 py-0.5 text-[#8fc3ff]">⚡ {hero.stamina.remaining}/{hero.stamina.max}</span>
        <button
          type="button"
          aria-expanded={today}
          aria-controls="hud-today"
          aria-label={`Today: ${hero.streak}-day streak${hero.blessings.length ? `, ${hero.blessings.length} blessings` : ""}`}
          onClick={() => setToday((v) => !v)}
          className="relative shrink-0 whitespace-nowrap rounded bg-black/20 px-2 py-0.5 text-[#ffb35a] focus-pixel"
        >
          🔥 {hero.streak} <span aria-hidden className="text-[10px] text-[#c9c3b6]">{today ? "▴" : "▾"}</span>
          {hero.blessings.length > 0 && <span aria-hidden className="absolute -right-1 -top-1 text-[10px]">✨</span>}
        </button>
      </div>

      {!today && <span hidden>{countdown}</span>}
      {today && (
        <div id="hud-today" className="pop-in absolute right-2 top-full z-50 mt-1 w-[min(320px,calc(100vw-16px))] space-y-1 rounded-[8px] border-[3px] border-[#1d2224] bg-[#262e31] p-2.5 text-[12px] text-[#f4ecd8] shadow-[0_4px_0_#1d2224]">
          <p>🔥 <b className="font-pixel">{hero.streak}-day streak</b>: play every day to keep it going.</p>
          {hero.blessings.map((b) => (
            <p key={b.kind} className="text-[#ffe066]">
              {BLESSING_INFO[b.kind].icon} <b className="font-pixel">{BLESSING_INFO[b.kind].name}</b>: +{Math.round(b.pct * 100)}% {BLESSING_INFO[b.kind].what} today
            </p>
          ))}
          <p className="text-[#c9c3b6]">
            ⏳ New quests in <span className="font-pixel text-white">{countdown}</span>
          </p>
          <p className="text-[#c9c3b6]">✨ {hero.xp.toLocaleString()} / {hero.xpToNext.toLocaleString()} XP to level {hero.level + 1}</p>
        </div>
      )}
    </header>
  );
}
