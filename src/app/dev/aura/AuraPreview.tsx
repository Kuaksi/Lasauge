"use client";
import { useSyncExternalStore } from "react";
import { PaperDoll } from "@/components/game/PaperDoll";
import { DEFAULT_APPEARANCE } from "@/lib/character/appearance";
import { RACES, RACE_IDS } from "@/lib/character/races";
import { SLOTS, type Tier } from "@/lib/game/config";
import type { EquippedTiers, HeroView } from "@/lib/sprites/hero-manifest";
import { UNIQUES } from "@/lib/gear/uniques";

const all = (t: Tier) => Object.fromEntries(SLOTS.map((s) => [s, t]));
const CLASSES = ["warrior", "rogue", "wizard", "shaman", "hunter"] as const;
const TIERS: Tier[] = ["common", "rare", "epic", "legendary"];

/** Dev fit check: every race × class × rarity, both body types, front + side. ?view=side */
function UniquesShowcase() {
  const looks = CLASSES.flatMap((cls, ci) => {
    const gear: Record<string, string> = {};
    for (const u of UNIQUES) if (u.cls === cls || (u.cls === null && !gear[u.slot])) gear[u.slot] = `mythic@${u.id}`;
    const alt: Record<string, string> = { ...gear };
    for (const u of UNIQUES) if (u.cls === null) alt[u.slot] = `mythic@${u.id}`;
    return [gear].map((g, k) => ({ cls, gear: g as EquippedTiers, race: RACE_IDS[(ci * 2 + k) % RACE_IDS.length] }));
  });
  return (
    <main className="fixed inset-0 z-50 overflow-auto bg-[#323b3e] p-4">
      {(["front", "side"] as HeroView[]).map((v) => (
        <div key={v} className="flex items-end gap-0">
          {looks.map((l, i) => (
            <PaperDoll key={i} view={v} appearance={{ ...DEFAULT_APPEARANCE, race: l.race, skinTone: RACES[l.race].skinTones[0], hairStyle: i % 10, hairColor: i % 12 }} cls={l.cls} gear={l.gear} scale={5} animate={false} />
          ))}
        </div>
      ))}
    </main>
  );
}

/** Every aura style: ?auras=1 */
const AURA_GEAR: [string, EquippedTiers][] = [
  ["legendary", { weapon: "legendary", chest: "legendary" }],
  ["Zelda", { weapon: "mythic@evils-bane" }],
  ["WoW", { weapon: "mythic@doom-hammer" }],
  ["Halo", { helmet: "mythic@spartan-visor" }],
  ["Mario", { offhand: "mythic@fire-flower" }],
  ["Valorant", { offhand: "mythic@soul-orb" }],
  ["CS:GO", { chest: "mythic@dragon-lore-coat" }],
  ["Minecraft", { gloves: "mythic@pickaxe-gauntlets" }],
  ["AC/FF", { helmet: "mythic@creed-hood" }],
  ["Wife Aggro", { ring: "lasauge@wife-aggro" }],
  ["Creator", { ring: "lasauge@creator-spark", cape: "lasauge@angel-wings" }],
  ["Newtype (Gundam)", { ring: "lasauge@gundam-aura" }],
];
function AurasShowcase() {
  return (
    <main className="fixed inset-0 z-50 flex flex-wrap items-end gap-2 overflow-auto bg-[#323b3e] p-4" data-testid="auras">
      {AURA_GEAR.map(([n, g]) => (
        <div key={n} className="text-center font-pixel text-[11px] text-white">
          <PaperDoll appearance={DEFAULT_APPEARANCE} cls="warrior" gear={g} scale={4} />
          {n}
        </div>
      ))}
    </main>
  );
}

/** The Assassin's Creed gift set on every class: ?set=ac */
const AC_GEAR: EquippedTiers = { helmet: "lasauge@ac-hood", chest: "lasauge@ac-robe", pants: "lasauge@ac-trousers", gloves: "lasauge@ac-bracers", boots: "lasauge@ac-boots", belt: "lasauge@ac-sash", cape: "lasauge@ac-cape", weapon: "rare" };
function AcShowcase() {
  return (
    <main className="fixed inset-0 z-50 overflow-auto bg-[#323b3e] p-4" data-testid="ac-set">
      {(["front", "side", "back"] as HeroView[]).map((v) => (
        <div key={v} className="flex items-end gap-2">
          {CLASSES.map((cls, i) => (
            <PaperDoll key={cls} view={v} appearance={{ ...DEFAULT_APPEARANCE, bodyType: i % 2 }} cls={cls} gear={AC_GEAR} scale={4} animate={false} />
          ))}
        </div>
      ))}
    </main>
  );
}

export function AuraPreview() {
  const search = useSyncExternalStore(() => () => {}, () => location.search, () => null);
  if (search === null) return null;
  const q = new URLSearchParams(search);
  if (q.get("u")) return <UniquesShowcase />;
  if (q.get("auras")) return <AurasShowcase />;
  if (q.get("set") === "ac") return <AcShowcase />;
  const view: HeroView = q.get("view") === "side" ? "side" : q.get("view") === "back" ? "back" : "front";
  return (
    <main className="fixed inset-0 z-50 overflow-auto bg-[#323b3e] p-3" data-testid="aura-grid">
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
