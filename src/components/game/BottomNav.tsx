"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/components/ui";
import { Logo } from "@/components/ui/Logo";
import { useGame } from "./GameContext";

interface Tab { href: string; label: string; icon: string; /** other sections that light up this tab */ also?: string[] }

/** The 4 places you go every day. Phone: these + "More" in the tab bar. PC: the sidebar lists everything. */
const MAIN: Tab[] = [
  { href: "/hub", label: "Town", icon: "🏛", also: ["/town"] },
  { href: "/hero", label: "Hero", icon: "🧙", also: ["/bag"] },
  { href: "/quest", label: "Quest", icon: "📜" },
  { href: "/fight", label: "Battle", icon: "⚔", also: ["/battle", "/arena", "/raid"] },
];
/** Everything else, under "More" on the phone. */
const MORE: Tab[] = [
  { href: "/shop", label: "Shop", icon: "🛒" },
  { href: "/ranks", label: "Ranks", icon: "🏆" },
  { href: "/mail", label: "Mail", icon: "📬" },
  { href: "/settings", label: "Settings", icon: "⚙" },
];

const isUnder = (path: string, h: string) => path === h || path.startsWith(h + "/");
const isActive = (path: string, t: Tab) => isUnder(path, t.href) || (t.also?.some((h) => isUnder(path, h)) ?? false);

export function BottomNav() {
  const path = usePathname();
  const { hero } = useGame();
  // the More sheet closes itself on navigation: it's open only for the page it was opened on
  const [moreOn, setMoreOn] = useState<string | null>(null);
  const moreOpen = moreOn === path;
  const moreActive = MORE.some((t) => isActive(path, t));

  const badge = (t: Tab) => {
    if (t.href === "/hero" && hero.abilityPoints > 0) return <Badge color="#1f5fb8" label={`${hero.abilityPoints} ability points to spend`}>{hero.abilityPoints}</Badge>;
    if (t.href === "/fight" && hero.arenaPending > 0) return <Badge color="#d6453c" label={`${hero.arenaPending} duels waiting for you`}>{hero.arenaPending}</Badge>;
    if (t.href === "/mail" && hero.mailUnread > 0) return <Badge color="#d6453c" label={`${hero.mailUnread} new letters`}>{hero.mailUnread}</Badge>;
    if (t.href === "/quest" && !hero.quest.finished) return <span className="absolute right-3 top-1 h-3 w-3 animate-pulse border-2 border-[#1d2224] bg-[#ff4d5e] lg:static lg:ml-auto" aria-label="Daily quest available" />;
    return null;
  };

  const item = (t: Tab, extra?: string) => {
    const active = isActive(path, t);
    return (
      <li key={t.href} className={extra}>
        <Link
          href={t.href}
          aria-current={active ? "page" : undefined}
          className={cn(
            "relative flex flex-col items-center gap-0.5 py-2 font-pixel text-[11px] focus-pixel lg:flex-row lg:gap-3 lg:rounded lg:px-3 lg:py-2.5 lg:text-[16px] lg:hover:bg-black/20",
            active ? "text-gold-300 lg:bg-black/30" : "text-[#b9c5c9]",
          )}
        >
          <span aria-hidden className={cn("text-[22px] leading-none", active && "-translate-y-0.5")}>{t.icon}</span>
          {t.label}
          {badge(t)}
          {active && <span aria-hidden className="absolute inset-x-3 top-0 h-1 bg-gold-400 lg:inset-x-auto lg:inset-y-2 lg:left-0 lg:h-auto lg:w-1" />}
        </Link>
      </li>
    );
  };

  const moreDot = hero.mailUnread > 0;
  return (
    <nav aria-label="Main" className={cn("fixed inset-x-0 bottom-0 sm:sticky sm:inset-x-auto border-t-4 border-[#1d2224] bg-gradient-to-b from-[#3d484c] to-[#323b3e] pb-[env(safe-area-inset-bottom)] shadow-[0_-3px_0_#1d2224] lg:order-first lg:top-0 lg:h-[100dvh] lg:w-52 lg:shrink-0 lg:border-r-4 lg:border-t-0 lg:pb-0 lg:shadow-[3px_0_0_#1d2224]", moreOpen ? "z-[2000]" : "z-40")}>
      <Link href="/hub" aria-label="Lasauge — town square" className="hidden px-3 pb-3 pt-5 focus-pixel lg:block"><Logo scale={1} /></Link>

      {/* phone: the More sheet pops up over the tab bar */}
      {moreOpen && (
        <>
          <button type="button" aria-label="Close menu" className="fixed inset-0 -z-10 bg-black/40 lg:hidden" onClick={() => setMoreOn(null)} />
          <div id="more-menu" className="pop-in absolute inset-x-2 bottom-full mb-2 rounded-[10px] border-4 border-[#1d2224] bg-[#323b3e] p-2 shadow-[0_4px_0_#1d2224] lg:hidden">
            <ul className="grid grid-cols-4 gap-1.5">
              {MORE.map((t) => {
                const active = isActive(path, t);
                return (
                  <li key={t.href}>
                    <Link href={t.href} aria-current={active ? "page" : undefined} className={cn("btn-pixel relative flex flex-col items-center gap-1 py-2.5 font-pixel text-[12px]", active ? "bg-gold-400 text-ink" : "bg-night-700 text-[#f4ecd8]")}>
                      <span aria-hidden className="text-[24px] leading-none">{t.icon}</span>
                      {t.label}
                      {badge(t)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}

      <ul className="grid grid-cols-5 lg:grid-cols-1 lg:gap-1 lg:px-2">
        {MAIN.map((t) => item(t))}
        {/* PC: the rest are listed right in the sidebar, under a divider */}
        <li aria-hidden className="hidden lg:mx-3 lg:my-2 lg:block lg:border-t-2 lg:border-black/30" />
        {MORE.map((t) => item(t, "hidden lg:block"))}
        <li className="lg:hidden">
          <button
            type="button"
            aria-expanded={moreOpen}
            aria-controls="more-menu"
            onClick={() => setMoreOn(moreOpen ? null : path)}
            className={cn("relative flex w-full flex-col items-center gap-0.5 py-2 font-pixel text-[11px] focus-pixel", moreActive || moreOpen ? "text-gold-300" : "text-[#b9c5c9]")}
          >
            <span aria-hidden className="text-[22px] leading-none">☰</span>
            More
            {moreDot && <span className="absolute right-3 top-1 h-3 w-3 border-2 border-[#1d2224] bg-[#d6453c]" aria-label="New mail" />}
            {moreActive && <span aria-hidden className="absolute inset-x-3 top-0 h-1 bg-gold-400" />}
          </button>
        </li>
      </ul>
    </nav>
  );
}

function Badge({ color, label, children }: { color: string; label: string; children: React.ReactNode }) {
  return (
    <span className="absolute right-2 top-0.5 min-w-4 border-2 border-[#1d2224] px-0.5 text-center text-[10px] leading-3 text-white lg:static lg:ml-auto" style={{ background: color }} aria-label={label}>
      {children}
    </span>
  );
}
