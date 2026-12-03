"use client";
import Link from "next/link";
import { useGame } from "@/components/game/GameContext";
import { cn } from "@/components/ui";
import { TOTAL_STAGES } from "@/lib/combat/stages";

/** One Battle tab: pick Boss Battle (campaign), Duel (arena), the Weekly Raid or the Daily Raid. */
export function FightMenu() {
  const { hero } = useGame();
  const modes = [
    {
      href: "/battle",
      icon: "🐲",
      title: "Boss Battle",
      desc: "Fight your way through the world map, one boss at a time.",
      note: `Boss ${Math.min(hero.highestStage + 1, TOTAL_STAGES)} of ${TOTAL_STAGES} · ⚡ ${hero.stamina.remaining}/${hero.stamina.max} tries today`,
      color: "from-[#8f2a2a] to-[#5e1b1b]",
    },
    {
      href: "/arena",
      icon: "🤺",
      title: "Duel",
      desc: "Challenge a friend: hero battle or trivia duel, live or anytime.",
      note: hero.arenaPending > 0 ? `${hero.arenaPending} challenge${hero.arenaPending > 1 ? "s" : ""} waiting!` : "Climb the arena ranks",
      badge: hero.arenaPending,
      color: "from-[#1f5fb8] to-[#163f78]",
    },
    {
      href: "/raid",
      icon: "🐉",
      title: "Weekly Raid",
      desc: "Team up against this week's raid boss. One HP bar for everyone.",
      note: "New boss every Monday · fights every day",
      color: "from-[#6a2fa0] to-[#43206a]",
    },
    {
      href: "/raid?raid=daily",
      icon: "🌅",
      title: "Daily Raid",
      desc: "A new boss every day. Kill it before midnight for a prize.",
      note: "3 fights a day + a bonus fight every hour",
      color: "from-[#b8741f] to-[#7a4a12]",
    },
  ];
  return (
    <div className="px-3 pb-6 pt-4 lg:mx-auto lg:max-w-[880px]">
      <h1 className="mb-3 text-center font-pixel text-2xl text-gold-300">⚔ Battle</h1>
      <ul className="grid gap-3 lg:grid-cols-2">
        {modes.map((m) => (
          <li key={m.href}>
            <Link
              href={m.href}
              className={cn("btn-pixel relative flex h-full items-center gap-4 bg-gradient-to-b p-4 text-left text-white focus-pixel lg:flex-col lg:text-center", m.color)}
            >
              <span aria-hidden className="text-[44px] leading-none lg:text-[64px]">{m.icon}</span>
              <span className="flex-1">
                <span className="block font-pixel text-[20px] text-gold-300">{m.title}</span>
                <span className="mt-1 block text-[14px] leading-snug text-[#f4ecd8]">{m.desc}</span>
                <span className="mt-1.5 block font-pixel text-[12px] text-[#ffe9a8]">{m.note}</span>
              </span>
              {!!m.badge && (
                <span className="absolute right-2 top-2 min-w-6 border-2 border-[#1d2224] bg-[#d6453c] px-1 text-center font-pixel text-[13px] text-white">{m.badge}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
