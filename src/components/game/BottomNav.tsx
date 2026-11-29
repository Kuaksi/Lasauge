"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui";
import { useGame } from "./GameContext";

const TABS = [
  { href: "/hero", label: "Hero", icon: "🧙" },
  { href: "/quest", label: "Quest", icon: "📜" },
  { href: "/battle", label: "Battle", icon: "⚔" },
  { href: "/bag", label: "Bag", icon: "🎒" },
  { href: "/ranks", label: "Ranks", icon: "🏆" },
];

export function BottomNav() {
  const path = usePathname();
  const { hero } = useGame();
  const questAvailable = !hero.quest.finished;
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[430px] border-t-4 border-[#140d08] bg-gradient-to-b from-[#3b2616] to-[#24160b] pb-[env(safe-area-inset-bottom)] shadow-[0_-3px_0_#5e3a20] sm:absolute">
      <ul className="grid grid-cols-5">
        {TABS.map((t) => {
          const active = path === t.href || (t.href !== "/hub" && path.startsWith(t.href + "/"));
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn("relative flex flex-col items-center gap-0.5 py-2 font-pixel text-[11px] focus-pixel", active ? "text-gold-300" : "text-[#c9b48c]")}
              >
                <span aria-hidden className={cn("text-[22px] leading-none", active && "-translate-y-0.5")}>{t.icon}</span>
                {t.label}
                {t.href === "/hero" && hero.abilityPoints > 0 && (
                  <span className="absolute right-2 top-0.5 min-w-4 border-2 border-[#140d08] bg-[#1f5fb8] px-0.5 text-[10px] leading-3 text-white" aria-label={`${hero.abilityPoints} ability points to spend`}>{hero.abilityPoints}</span>
                )}
                {t.href === "/quest" && questAvailable && (
                  <span className="absolute right-3 top-1 h-3 w-3 animate-pulse border-2 border-[#140d08] bg-[#ff4d5e]" aria-label="Daily quest available" />
                )}
                {active && <span aria-hidden className="absolute inset-x-3 top-0 h-1 bg-gold-400" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
