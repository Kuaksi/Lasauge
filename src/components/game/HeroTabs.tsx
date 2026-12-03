"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/components/ui";
import { useGame } from "./GameContext";

export const HERO_TABS = ["overview", "bag", "talents", "abilities", "pets"] as const;
export type HeroTab = (typeof HERO_TABS)[number];

const LABEL: Record<HeroTab, [string, string]> = { overview: ["🧙", "Hero"], bag: ["🎒", "Bag"], talents: ["🌟", "Talents"], abilities: ["✨", "Skills"], pets: ["🐾", "Pets"] };
const hrefFor = (t: HeroTab) => (t === "overview" ? "/hero" : t === "bag" ? "/bag" : `/hero?tab=${t}`);

/** Which Hero tab a /hero URL is on. */
export function useHeroTab(): HeroTab {
  const q = useSearchParams().get("tab");
  return (HERO_TABS as readonly string[]).includes(q ?? "") && q !== "bag" ? (q as HeroTab) : "overview";
}

/** The tab strip shared by the Hero page and the Bag (the Bag lives inside Hero). */
export function HeroTabs() {
  const path = usePathname();
  const tab = useHeroTab();
  const { hero } = useGame();
  const current: HeroTab = path.startsWith("/bag") ? "bag" : tab;
  return (
    <nav aria-label="Hero sections" className="px-2 pt-3 lg:max-w-[640px] lg:px-0">
      <ul className="grid grid-cols-5 gap-1.5">
        {HERO_TABS.map((t) => (
          <li key={t}>
            <Link
              href={hrefFor(t)}
              scroll={false}
              aria-current={current === t ? "page" : undefined}
              className={cn("btn-pixel relative flex flex-col items-center gap-0.5 px-1 py-1.5 font-pixel text-[12px] sm:flex-row sm:justify-center sm:gap-1.5 sm:text-[13px]", current === t ? "bg-gold-400 text-ink" : "bg-night-700 text-[#f4ecd8]")}
            >
              <span aria-hidden className="text-[18px] leading-none sm:text-[15px]">{LABEL[t][0]}</span>
              {LABEL[t][1]}
              {t === "talents" && hero.abilityPoints > 0 && (
                <span className="absolute -right-1.5 -top-1.5 min-w-4 border-2 border-[#1d2224] bg-[#1f5fb8] px-0.5 text-center text-[10px] leading-3 text-white" aria-label={`${hero.abilityPoints} points to spend`}>{hero.abilityPoints}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
