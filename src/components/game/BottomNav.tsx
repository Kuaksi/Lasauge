"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui";
import { Logo } from "@/components/ui/Logo";
import { useGame } from "./GameContext";

interface Tab { href: string; label: string; icon: string; /** other sections that light up this tab */ also?: string[] }

const TABS: Tab[] = [
  { href: "/hub", label: "Town", icon: "🏛" },
  { href: "/hero", label: "Hero", icon: "🧙" },
  { href: "/quest", label: "Quest", icon: "📜" },
  { href: "/fight", label: "Battle", icon: "⚔", also: ["/battle", "/arena", "/raid"] },
  { href: "/bag", label: "Bag", icon: "🎒" },
  { href: "/ranks", label: "Ranks", icon: "🏆" },
  { href: "/shop", label: "Shop", icon: "🛒" },
];

export function BottomNav() {
  const path = usePathname();
  const { hero } = useGame();
  const questAvailable = !hero.quest.finished;
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 sm:sticky sm:inset-x-auto border-t-4 border-[#1d2224] bg-gradient-to-b from-[#3d484c] to-[#323b3e] pb-[env(safe-area-inset-bottom)] shadow-[0_-3px_0_#1d2224] lg:order-first lg:top-0 lg:h-[100dvh] lg:w-52 lg:shrink-0 lg:border-r-4 lg:border-t-0 lg:pb-0 lg:shadow-[3px_0_0_#1d2224]">
      <Link href="/hub" aria-label="Lasauge — town square" className="hidden px-3 pb-3 pt-5 focus-pixel lg:block"><Logo scale={1} /></Link>
      <ul className="grid grid-cols-7 lg:grid-cols-1 lg:gap-1 lg:px-2">
        {TABS.map((t) => {
          const under = (h: string) => path === h || path.startsWith(h + "/");
          const active = (t.href === "/hub" ? under("/hub") || path.startsWith("/town/") : under(t.href)) || (t.also?.some(under) ?? false);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex flex-col items-center gap-0.5 py-2 font-pixel text-[10px] min-[420px]:text-[11px] focus-pixel lg:flex-row lg:gap-3 lg:rounded lg:px-3 lg:py-2.5 lg:text-[16px] lg:hover:bg-black/20",
                  active ? "text-gold-300 lg:bg-black/30" : "text-[#b9c5c9]",
                )}
              >
                <span aria-hidden className={cn("text-[22px] leading-none", active && "-translate-y-0.5")}>{t.icon}</span>
                {t.label}
                {t.href === "/hero" && hero.abilityPoints > 0 && (
                  <span className="absolute right-2 top-0.5 min-w-4 border-2 border-[#1d2224] bg-[#1f5fb8] px-0.5 text-[10px] leading-3 text-white" aria-label={`${hero.abilityPoints} ability points to spend`}>{hero.abilityPoints}</span>
                )}
                {t.href === "/fight" && hero.arenaPending > 0 && (
                  <span className="absolute right-2 top-0.5 min-w-4 border-2 border-[#1d2224] bg-[#d6453c] px-0.5 text-[10px] leading-3 text-white" aria-label={`${hero.arenaPending} duels waiting for you`}>{hero.arenaPending}</span>
                )}
                {t.href === "/quest" && questAvailable && (
                  <span className="absolute right-3 top-1 h-3 w-3 animate-pulse border-2 border-[#1d2224] bg-[#ff4d5e]" aria-label="Daily quest available" />
                )}
                {active && <span aria-hidden className="absolute inset-x-3 top-0 h-1 bg-gold-400 lg:inset-x-auto lg:inset-y-2 lg:left-0 lg:h-auto lg:w-1" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
