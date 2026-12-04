"use client";
import { useState } from "react";
import { PetSprite } from "@/components/game/PetSprite";
import { RaidStrikeScene, StrikeScene } from "@/components/game/RaidStrikeScene";
import { CLASS_IDS } from "@/lib/character/classes";
import { RACES, RACE_IDS, type RaceId } from "@/lib/character/races";
import { DEFAULT_APPEARANCE } from "@/lib/character/appearance";
import { Button, ItemFrame, Modal, Panel, Parchment, StatBar, TierBadge, Tooltip, useToast } from "@/components/ui";
import { TIERS } from "@/lib/game/config";

export function Showcase() {
  const [open, setOpen] = useState(false);
  const [race, setRace] = useState<RaceId>("orc");
  const [replay, setReplay] = useState(0);
  const toast = useToast();
  return (
    <main className="space-y-8 p-4 pb-16">
      <h1 className="font-pixel text-2xl text-gold-300">UI Kit</h1>

      <Panel title="Wood Panel">
        <p className="text-[15px]">Carved wood border with gold rivets. Dark slate content.</p>
      </Panel>

      <Panel variant="stone" title="Stone Panel">
        <Parchment>
          <p>Parchment content area inside a stone frame. Ink-colored body text for contrast.</p>
        </Parchment>
      </Panel>

      <Panel title="Buttons">
        <div className="flex flex-wrap gap-3">
          <Button>Gold</Button>
          <Button variant="red">Red</Button>
          <Button variant="green" icon="✓">Green</Button>
          <Button variant="blue" size="sm">Small</Button>
          <Button variant="wood" size="lg">Large</Button>
          <Button disabled>Disabled</Button>
        </div>
      </Panel>

      <Panel title="Tiers">
        <div className="flex flex-wrap gap-2">
          {TIERS.map((t) => <TierBadge key={t} tier={t} />)}
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          {TIERS.map((t) => (
            <ItemFrame key={t} tier={t} label={t}>
              <span className="font-pixel text-xs uppercase">{t.slice(0, 3)}</span>
            </ItemFrame>
          ))}
          <ItemFrame tier="empty" />
        </div>
        <div className="mt-4 flex flex-wrap items-end gap-3 rounded bg-[#2a3f2a] p-3" data-testid="pet-auras">
          {(["common", "uncommon", "rare", "epic", "legendary", "mythic"] as const).map((g) => (
            <div key={g} className="text-center font-pixel text-[10px] text-white">
              <PetSprite sprite="beast-fox" size={64} grade={g} label={g} />
              <div>{g}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 space-y-3" data-testid="item-cards">
        </div>
      </Panel>

      <Panel title="Special hits">
        <div className="mb-3 flex flex-wrap gap-1" data-testid="special-races">
          {[...RACE_IDS, "creator" as const].map((r) => (
            <Button key={r} size="sm" variant={r === race ? "gold" : "dark"} onClick={() => { setRace(r); setReplay((x) => x + 1); }}>{r}</Button>
          ))}
          <Button size="sm" variant="blue" onClick={() => setReplay((x) => x + 1)}>Replay</Button>
        </div>
        <div className="grid gap-3 lg:grid-cols-2" data-testid="special-hits">
          {CLASS_IDS.map((cls) => (
            <RaidStrikeScene
              key={`${cls}-${race}-${replay}`}
              hero={{ name: cls, cls, appearance: { ...DEFAULT_APPEARANCE, race, skinTone: RACES[race].skinTones[0] }, gear: {}, pet: cls === "hunter" ? { sprite: "beast-fox" } : null }}
              strike={{ bossName: "Carnage", sprite: "raid-carnage", dealt: 1000, hp: 9000, maxHp: 21000, killed: false, tier: "mythic" }}
            />
          ))}
        </div>
        <div className="mt-3 grid gap-3 lg:grid-cols-2" data-testid="duel-hits">
          <StrikeScene
            key={`duel-a-${race}-${replay}`}
            attacker={{ name: "You", cls: "wizard", appearance: { ...DEFAULT_APPEARANCE, race, skinTone: RACES[race].skinTones[0] }, gear: {} }}
            target={{ kind: "hero", look: { name: "Rival", cls: "warrior", appearance: { ...DEFAULT_APPEARANCE, race: "orc", skinTone: 8 }, gear: {} } }}
            tier="legendary"
            dealt={700}
            caption="Round 2: you win it!"
          />
          <StrikeScene
            key={`duel-b-${race}-${replay}`}
            flip
            attacker={{ name: "Rival", cls: "warrior", appearance: { ...DEFAULT_APPEARANCE, race: "orc", skinTone: 8 }, gear: {} }}
            target={{ kind: "hero", look: { name: "You", cls: "wizard", appearance: { ...DEFAULT_APPEARANCE, race, skinTone: RACES[race].skinTones[0] }, gear: {} } }}
            tier="rare"
            dealt={350}
            caption="Round 3: Rival wins it"
          />
        </div>
      </Panel>

      <Panel title="Bars">
        <div className="space-y-2">
          <StatBar kind="hp" value={420} max={600} label="HP" />
          <StatBar kind="xp" value={30} max={100} label="XP" />
          <StatBar kind="stamina" value={7} max={12} label="Stamina" />
        </div>
      </Panel>

      <Panel title="Overlays">
        <div className="flex flex-wrap gap-3">
          <Tooltip content="+12 INT, +4% Crit">
            <Button variant="dark" size="sm">Hover me</Button>
          </Tooltip>
          <Button size="sm" onClick={() => setOpen(true)}>Open modal</Button>
          <Button size="sm" variant="blue" onClick={() => toast("Quest complete!", "success")}>Toast</Button>
          <Button size="sm" variant="red" onClick={() => toast("Not enough Essence", "error")}>Error</Button>
        </div>
      </Panel>

      <Modal open={open} onClose={() => setOpen(false)} title="Upgrade!">
        <p className="mb-4">This is a modal window with a title ribbon.</p>
        <Button block onClick={() => setOpen(false)}>Equip</Button>
      </Modal>
    </main>
  );
}
