"use client";
import { PaperDoll } from "@/components/game/PaperDoll";
import { DEFAULT_APPEARANCE } from "@/lib/character/appearance";
import { SLOTS, type Tier } from "@/lib/game/config";

const all = (t: Tier) => Object.fromEntries(SLOTS.map((s) => [s, t]));

/** Dev preview of gear tiers and auras. */
export default function AuraPreview() {
  return (
    <main className="grid grid-cols-2 gap-2 bg-[#2b2433] p-2">
      <PaperDoll appearance={DEFAULT_APPEARANCE} cls="warrior" gear={all("epic")} scale={4} />
      <PaperDoll appearance={{ ...DEFAULT_APPEARANCE, hairColor: 3 }} cls="hunter" gear={all("legendary")} scale={4} />
      <PaperDoll appearance={{ ...DEFAULT_APPEARANCE, hairStyle: 2, hairColor: 8 }} cls="wizard" gear={{ ...all("legendary"), weapon: "mythic" }} scale={4} />
      <PaperDoll appearance={{ ...DEFAULT_APPEARANCE, skinTone: 5, hairStyle: 4 }} cls="warrior" gear={all("mythic")} scale={4} />
    </main>
  );
}
