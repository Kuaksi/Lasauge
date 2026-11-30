"use client";
import { PaperDoll } from "@/components/game/PaperDoll";
import { DEFAULT_APPEARANCE } from "@/lib/character/appearance";
import { RACES, RACE_IDS } from "@/lib/character/races";
import { SLOTS, type Tier } from "@/lib/game/config";
import type { HeroView } from "@/lib/sprites/hero-manifest";

const all = (t: Tier) => Object.fromEntries(SLOTS.map((s) => [s, t]));
const CLASSES = ["warrior", "rogue", "wizard", "shaman", "hunter"] as const;
const TIERS: Tier[] = ["common", "rare", "epic", "legendary"];

/** Dev fit check: every race × class × rarity, both body types, front + side. ?view=side */
export function AuraPreview() {
  const view: HeroView = typeof window !== "undefined" && new URLSearchParams(location.search).get("view") === "side" ? "side" : "front";
  return (
    <main className="fixed inset-0 z-50 overflow-auto bg-[#2b2433] p-3" data-testid="aura-grid">
      {RACE_IDS.map((race, ri) => (
        <div key={race} className="flex items-end gap-1">
          <span className="w-16 shrink-0 font-pixel text-[11px] text-white">{RACES[race].name}</span>
          {CLASSES.map((cls, ci) =>
            TIERS.map((t, ti) => (
              <PaperDoll
                key={`${cls}-${t}`}
                view={view}
                appearance={{ ...DEFAULT_APPEARANCE, race, bodyType: (ci + ti) % 2, hairStyle: (ri + ci) % 10, hairColor: (ri * 3 + ci) % 12, skinTone: RACES[race].skinTones[ci % RACES[race].skinTones.length] }}
                cls={cls}
                gear={t === "common" && ci % 2 ? { ...all(t), helmet: undefined } : all(t)}
                scale={2}
                animate={false}
              />
            )),
          )}
        </div>
      ))}
    </main>
  );
}
