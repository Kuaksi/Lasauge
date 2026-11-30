"use client";
import { PaperDoll } from "@/components/game/PaperDoll";
import { DEFAULT_APPEARANCE } from "@/lib/character/appearance";
import { SLOTS, type Tier } from "@/lib/game/config";

const all = (t: Tier) => Object.fromEntries(SLOTS.map((s) => [s, t]));
const CLASSES = ["warrior", "rogue", "wizard", "shaman", "hunter"] as const;
const TIERS: Tier[] = ["common", "uncommon", "rare", "epic", "legendary", "mythic"];

/** Dev preview of every class × gear tier (and auras). */
export function AuraPreview() {
  return (
    <main className="fixed inset-0 z-50 grid w-max grid-cols-7 gap-4 overflow-auto bg-[#2b2433] p-4" data-testid="aura-grid">
      {CLASSES.map((cls, ci) => [
        <PaperDoll key={`${cls}-none`} appearance={{ ...DEFAULT_APPEARANCE, hairStyle: ci * 2, hairColor: ci + 1 }} cls={cls} gear={{}} scale={3} />,
        ...TIERS.map((t) => (
          <PaperDoll key={`${cls}-${t}`} appearance={{ ...DEFAULT_APPEARANCE, hairStyle: ci * 2, hairColor: ci + 1, skinTone: ci }} cls={cls} gear={all(t)} scale={3} />
        )),
      ])}
    </main>
  );
}
