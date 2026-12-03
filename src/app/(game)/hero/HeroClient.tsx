"use client";
import { useEffect, useState } from "react";
import { PaperDoll, auraFor } from "@/components/game/PaperDoll";
import { PetSprite } from "@/components/game/PetSprite";
import { TierBadge } from "@/components/ui";
import type { Tier } from "@/lib/game/config";
import { useGame } from "@/components/game/GameContext";
import { RACES } from "@/lib/character/races";
import { Button, Modal, Panel, cn, useToast } from "@/components/ui";
import { CLASSES } from "@/lib/character/classes";
import type { CombatStats } from "@/lib/combat/stats";

type SetRow = { id: string; name: string; build: string; count: number; bonuses: { pieces: number; text: string }[] };
import { canSpend, type TalentNode, type TalentRanks } from "@/lib/combat/talents";
import { ABILITIES, LOADOUT_SIZE, specOf } from "@/lib/combat/abilities";
import { TalentTree } from "@/components/hero/TalentTree";
import { CLASS_TRAITS } from "@/lib/combat/traits";
import { play } from "@/lib/client/sfx";
import { HeroTabs, useHeroTab } from "@/components/game/HeroTabs";
import type { PoseName } from "@/lib/sprites/hero-manifest";
import { PET_GRADE_BY_ID, type PetGrade } from "@/lib/game/pets";

interface PetRow { id: string; name: string; sprite: string; rarity: Tier; blurb: string; zone: number; boss: boolean; owned: boolean; grade: PetGrade; power: { strike: number; hpPct: number } }
interface PetState { party: string[]; max: number; pets: PetRow[] }
interface TalentState { ranks: TalentRanks; total: number; spent: number; level: number; learned: string[]; loadout: string[]; respecCost: number; essence: number }

const PREVIEW_POSES: { label: string; poses: PoseName[] }[] = [
  { label: "Idle", poses: [] },
  { label: "Attack", poses: ["attack0", "attack1", "attack2", "attack2"] },
  { label: "Cast", poses: ["cast0", "cast1", "cast1", "cast0"] },
];

export function HeroClient() {
  const { hero, refresh } = useGame();
  const toast = useToast();
  const [stats, setStats] = useState<CombatStats | null>(null);
  const [sets, setSets] = useState<SetRow[]>([]);
  const [talents, setTalents] = useState<TalentState | null>(null);
  const [facing, setFacing] = useState<"left" | "right">("right");
  const [pose, setPose] = useState<PoseName | undefined>();
  const [node, setNode] = useState<TalentNode | null>(null);
  const [pets, setPets] = useState<PetState | null>(null);
  const [petInfo, setPetInfo] = useState<PetRow | null>(null);
  const tab = useHeroTab();
  const def = CLASSES[hero.cls];
  const aura = auraFor(hero.gear);

  useEffect(() => {
    let alive = true;
    Promise.all([fetch("/api/items").then((r) => r.json()), fetch("/api/talents").then((r) => r.json()), fetch("/api/pets").then((r) => r.json())]).then(([inv, t, p]) => {
      if (!alive) return;
      { setStats((inv as { stats: CombatStats }).stats); setSets((inv as { sets?: SetRow[] }).sets ?? []); }
      setTalents(t as TalentState);
      setPets(p as PetState);
    });
    return () => {
      alive = false;
    };
  }, [hero.level, hero.gear]);

  function preview(poses: PoseName[]) {
    if (!poses.length) return setPose(undefined);
    play(poses[0].startsWith("cast") ? "spell" : "hit");
    poses.forEach((p, i) => setTimeout(() => setPose(p), i * 140));
    setTimeout(() => setPose(undefined), poses.length * 140 + 200);
  }

  async function learn(n: TalentNode) {
    const res = await fetch("/api/talents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nodeId: n.id }) });
    const data = await res.json();
    if (!res.ok) return toast(data.error ?? "Could not learn that.", "error");
    play("upgrade");
    setTalents(data as TalentState);
    const inv = await fetch("/api/items").then((r) => r.json());
    { setStats((inv as { stats: CombatStats }).stats); setSets((inv as { sets?: SetRow[] }).sets ?? []); }
    void refresh();
  }

  async function reset() {
    if (!talents || !window.confirm(`Reset all talents for ${talents.respecCost} Essence?`)) return;
    const res = await fetch("/api/talents/reset", { method: "POST" });
    const data = await res.json();
    if (!res.ok) return toast(data.error ?? "Could not reset.", "error");
    setTalents(data as TalentState);
    toast("Talent points refunded.", "info");
    void refresh();
  }

  async function saveLoadout(ids: string[]) {
    const res = await fetch("/api/talents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ loadout: ids }) });
    const data = await res.json();
    if (!res.ok) return toast(data.error ?? "Could not change abilities.", "error");
    play("equip");
    setTalents(data as TalentState);
  }

  async function saveParty(ids: string[]) {
    const res = await fetch("/api/pets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ party: ids }) });
    const data = await res.json();
    if (!res.ok) return toast(data.error ?? "Could not change pets.", "error");
    play("equip");
    setPets(data as PetState);
    setPetInfo(null);
    const inv = await fetch("/api/items").then((r) => r.json());
    { setStats((inv as { stats: CombatStats }).stats); setSets((inv as { sets?: SetRow[] }).sets ?? []); }
    void refresh();
  }

  const left = talents ? talents.total - talents.spent : 0;

  return (
    <>
    <HeroTabs />
    <div className="space-y-2 px-3 pb-6 pt-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6 lg:space-y-0 lg:px-0">
      {tab === "overview" && (<>
      {/* Preview stage */}
      <section aria-label="Hero preview" className="lg:col-start-1 lg:row-start-1 overflow-hidden rounded-[10px] border-4 border-[#24304d] bg-[#24304d] shadow-[0_4px_0_#141a2c]">
        <div className="flex items-center justify-between bg-[#2f3f66] px-3 py-1.5">
          <div>
            <p className="font-pixel text-[17px] text-white">{hero.name}</p>
            <p className="text-[12px] text-[#c8d4ff]">
              {RACES[hero.appearance.race].icon} {RACES[hero.appearance.race].name} · {def.icon} Lv {hero.level} {def.name}{hero.activeTitle ? ` · “${hero.activeTitle}”` : ""}
            </p>
          </div>
          {aura && (
            <span className={cn("border-2 border-[#1d2224] px-2 py-0.5 font-pixel text-[11px] text-white", aura.id === "legendary" ? "glow-legendary bg-[#d9731f]" : aura.id === "saiyan" ? "glow-legendary bg-[#e0a800]" : aura.id === "creator" ? "glow-creator" : "glow-mythic bg-[#b81f3a]")}>
              {aura.name}
            </span>
          )}
        </div>
        {hero.titles.length > 0 && (
          <label className="flex items-center gap-2 bg-[#28365a] px-3 py-1.5 text-[12px] text-[#c8d4ff]">
            <span className="font-pixel">🏷 Title</span>
            <select
              aria-label="Your title"
              value={hero.activeTitle ?? ""}
              onChange={async (e) => {
                await fetch("/api/character/title", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: e.target.value || null }) });
                void refresh();
              }}
              className="min-w-0 flex-1 rounded border-2 border-[#1d2224] bg-[#1d2640] px-1 py-0.5 font-pixel text-[12px] text-white"
            >
              <option value="">— none —</option>
              {hero.titles.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        )}
        <div className="relative flex h-[300px] items-end justify-center bg-[radial-gradient(ellipse_at_50%_85%,#ffffff_0%,#e8eefc_35%,#b9c8ef_70%,#8fa3d6_100%)]">
          <div aria-hidden className="absolute bottom-[17px] left-1/2 h-3.5 w-32 -translate-x-1/2 rounded-[50%] bg-[#6a7fb8]/50" />
          <div className="relative mb-3">
            <PaperDoll appearance={hero.appearance} cls={hero.cls} gear={hero.gear} scale={4} facing={facing} pose={pose} label={`${hero.name}, full preview`} />
          </div>
          <div className="absolute inset-x-2 top-2 flex justify-between">
            <button type="button" className="btn-pixel h-9 w-9 bg-white text-[#2f3f66]" aria-label="Face left" onClick={() => setFacing("left")}>◀</button>
            <button type="button" className="btn-pixel h-9 w-9 bg-white text-[#2f3f66]" aria-label="Face right" onClick={() => setFacing("right")}>▶</button>
          </div>
        </div>
        <div className="flex gap-1.5 bg-[#2f3f66] p-2">
          {PREVIEW_POSES.map((p) => (
            <Button key={p.label} size="sm" variant="blue" className="flex-1" onClick={() => preview(p.poses)}>{p.label}</Button>
          ))}
        </div>
      </section>

      <Panel title="Race & Class" className="mt-10 lg:col-start-1 lg:row-start-2">
        <p className="font-pixel text-[16px]">{RACES[hero.appearance.race].icon} {RACES[hero.appearance.race].name}</p>
        <p className="mt-1 text-[13px] text-[#9fe0a0]">✦ {RACES[hero.appearance.race].perk}</p>
        <p className="mt-1 text-[11px] text-[#9aa3b5]">Your race is chosen for life.</p>
        <p className="mt-3 font-pixel text-[14px]">{def.icon} {def.name}</p>
        <p className="mt-1 text-[13px]"><span className="text-[#8fd3ff]">Passive · {def.passive.name}</span> — {def.passive.desc}</p>
        <p className="mt-1 text-[13px]"><span className="text-[#9fe0a0]">Trait · {CLASS_TRAITS[hero.cls].name}</span> — {CLASS_TRAITS[hero.cls].desc}</p>
      </Panel>

      {stats && (
        <Panel title="Stats" className="mt-10 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[14px]">
            {[
              ["❤ HP", stats.hp],
              ["💧 MP", stats.mp],
              ["⚔ Attack", stats.attack],
              ["🛡 Armor", Math.round(stats.armor)],
              ["🎯 Crit", `${Math.round(stats.critChance * 100)}%`],
              ["⏱ Haste", `${Math.round(stats.hastePct * 100)}%`],
              ["STR", stats.totals.str],
              ["AGI", stats.totals.agi],
              ["INT", stats.totals.int],
              ["SPI", stats.totals.spi],
              ["STA", stats.totals.sta],
              ["⭐ Power", stats.power],
            ].map(([k, v]) => (
              <div key={String(k)} className="flex justify-between border-b border-[#3a3448] py-0.5">
                <dt className={cn(String(k) === def.primary.toUpperCase() && "text-gold-300")}>{k}</dt>
                <dd className="font-pixel">{v}</dd>
              </div>
            ))}
          </dl>
          {sets.length > 0 && (
            <div className="mt-3 space-y-2 text-[13px]">
              {sets.map((s) => (
                <div key={s.id}>
                  <p className="font-pixel text-[#9fe0a0]">{s.name} set ({s.count}/6) · {s.build} build</p>
                  {s.bonuses.map((b) => (
                    <p key={b.pieces} className={s.count >= b.pieces ? "text-[#e8e0d0]" : "text-[#6f6a78]"}>
                      {s.count >= b.pieces ? "✓" : "·"} ({b.pieces}) {b.text}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}

      </>)}

      {tab === "pets" && pets && (
        <Panel title="Pets" className="mt-10 lg:col-span-2">
          <p className="mb-2 text-[12px] text-[#c9c3b6]">Every monster you defeat joins you as a pet. Bring up to {pets.max} into each fight{hero.cls === "hunter" ? " (your wolf takes the third spot)" : ""} — they attack every turn and add max HP.</p>
          <div className="mb-2 flex items-center gap-1.5">
            <span className="font-pixel text-[12px] text-gold-300">Party</span>
            {Array.from({ length: pets.max }, (_, i) => {
              const p = pets.pets.find((x) => x.id === pets.party[i]);
              return (
                <button key={i} type="button" onClick={() => p && setPetInfo(p)} className={cn("flex h-12 w-12 items-center justify-center rounded border-[3px]", p ? "border-gold-400 bg-[#2a3f2a]" : "border-dashed border-[#3a3448] bg-[#1a1626]")} aria-label={p ? `${p.name} in party` : "Empty pet slot"}>
                  {p ? <PetSprite sprite={p.sprite} size={36} grade={p.grade} /> : <span className="text-[11px] text-[#6f6a78]">—</span>}
                </button>
              );
            })}
          </div>
          <ul className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-9">
            {pets.pets.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setPetInfo(p)}
                  aria-label={p.owned ? `${p.name}${pets.party.includes(p.id) ? ", in party" : ""}` : `Unknown pet from zone ${p.zone}`}
                  className={cn("relative flex w-full flex-col items-center rounded border-[3px] bg-[#1a1626] p-1 focus-pixel", pets.party.includes(p.id) ? "border-gold-400" : "border-[#3a3448]")}
                >
                  <PetSprite sprite={p.sprite} size={44} locked={!p.owned} grade={p.owned ? p.grade : undefined} />
                  <span className="mt-0.5 w-full truncate text-center font-pixel text-[9px]">{p.owned ? p.name : "???"}</span>
                  <span className="absolute right-0.5 top-0.5 h-2.5 w-2.5 border border-black" style={{ background: p.owned ? PET_GRADE_BY_ID[p.grade].color : "#6f6a78" }} title={p.owned ? `${PET_GRADE_BY_ID[p.grade].label} pet` : undefined} aria-hidden />
                  {pets.party.includes(p.id) && <span className="absolute left-0.5 top-0.5 text-[10px]" aria-hidden>⭐</span>}

                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-center text-[12px]">{pets.pets.filter((p) => p.owned).length}/{pets.pets.length} captured</p>
        </Panel>
      )}

      <Modal open={!!petInfo} onClose={() => setPetInfo(null)} title={petInfo?.owned ? petInfo.name : "Unknown pet"}>
        {petInfo && pets && (
          <div className="space-y-3 text-center">
            <PetSprite sprite={petInfo.sprite} size={96} locked={!petInfo.owned} grade={petInfo.owned ? petInfo.grade : undefined} />
            <div><TierBadge tier={petInfo.owned ? petInfo.grade : petInfo.rarity} /></div>
            {petInfo.owned ? (
              <>
                <p className="font-pixel text-[13px]" style={{ color: PET_GRADE_BY_ID[petInfo.grade].color }}>
                  {PET_GRADE_BY_ID[petInfo.grade].label} pet{petInfo.grade !== "common" ? ` · ×${PET_GRADE_BY_ID[petInfo.grade].mult} power` : ""}
                </p>
                <p className="text-[14px]">{petInfo.blurb}</p>
                {petInfo.grade !== "mythic" && <p className="text-[12px] text-[#c9c3b6]">Beat this monster again for a chance at a rarer one (Uncommon 28.5% · Rare 13% · Epic 5% · Legendary 2.5% · Mythic 1%).</p>}
                <p className="font-pixel text-[12px] text-[#8fd3ff]">Strikes for {Math.round(petInfo.power.strike * 100)}% attack each turn · +{Math.round(petInfo.power.hpPct * 100)}% HP</p>
                {pets.party.includes(petInfo.id) ? (
                  <Button block variant="dark" onClick={() => saveParty(pets.party.filter((x) => x !== petInfo.id))}>Leave behind</Button>
                ) : pets.party.length < pets.max ? (
                  <Button block variant="green" onClick={() => saveParty([...pets.party, petInfo.id])}>Bring to fights</Button>
                ) : (
                  <Button block variant="green" onClick={() => saveParty([...pets.party.slice(1), petInfo.id])}>Swap in (replaces {pets.pets.find((x) => x.id === pets.party[0])?.name})</Button>
                )}
              </>
            ) : (
              <p className="text-[14px]">{petInfo.id === "pet-venom" ? "Reward for everyone who fought Carnage in the event raid: if the group kills Carnage before the weekly reset, every raider gets Venom at Mythic rarity." : petInfo.id.startsWith("raid-") ? "A weekly raid boss. When the group kills it, everyone who helped has a chance to tame it — the more damage you do, the better your odds." : `Defeat this monster${petInfo.boss ? " — the boss" : ""} in zone ${petInfo.zone} to capture it.`}</p>
            )}
          </div>
        )}
      </Modal>

      {tab === "abilities" && talents && (
        <Panel title="Abilities" className="mt-10 lg:col-span-2">
          <p className="mb-2 text-[12px] text-[#c9c3b6]">Take {LOADOUT_SIZE} abilities into battle. Unlock more in Talents.</p>
          <div className="grid grid-cols-4 gap-1.5">
            {Array.from({ length: LOADOUT_SIZE }, (_, i) => {
              const ab = ABILITIES[talents.loadout[i]];
              return (
                <button key={i} type="button" disabled={!ab} onClick={() => ab && saveLoadout(talents.loadout.filter((x) => x !== ab.id))} aria-label={ab ? `${ab.name} equipped in slot ${i + 1}, tap to remove` : `Empty slot ${i + 1}`}
                  className={cn("btn-pixel flex min-h-[64px] flex-col items-center justify-center px-1 py-1 text-[10px] leading-tight", ab ? "bg-gradient-to-b from-[#5a7bd6] to-[#2a3f8f] text-white" : "border-dashed bg-[#1a1626] text-[#6f6a78]")}>
                  {ab ? (<><span aria-hidden className="text-[20px]">{ab.icon}</span><span className="font-pixel">{ab.name}</span><span className="text-[9px] text-[#8fd3ff]">{ab.mana} MP · {ab.cd}T</span></>) : `Slot ${i + 1}`}
                </button>
              );
            })}
          </div>
          <ul className="mt-3 space-y-1">
            {talents.learned.map((id) => {
              const ab = ABILITIES[id];
              const on = talents.loadout.includes(id);
              const spec = specOf(hero.cls, ab.spec);
              return (
                <li key={id} className="flex items-center gap-2 rounded border-2 border-[#1d2224] bg-[#262e31] p-1.5">
                  <span aria-hidden className="text-[22px]">{ab.icon}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-pixel text-[13px]" style={{ color: spec?.color }}>{ab.name}{ab.tier === "capstone" ? " ★" : ""} <span className="text-[10px] text-[#9aa3b5]">{spec?.name} · {ab.mana} MP · {ab.cd}T cooldown</span></p>
                    <p className="text-[12px] text-[#c9c3b6]">{ab.desc}</p>
                  </div>
                  <Button size="sm" variant={on ? "dark" : "blue"} disabled={!on && talents.loadout.length >= LOADOUT_SIZE} onClick={() => saveLoadout(on ? talents.loadout.filter((x) => x !== id) : [...talents.loadout, id])}>{on ? "Remove" : "Equip"}</Button>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}

      {tab === "talents" && talents && (
        <Panel title="Talent Tree" className="mt-10 lg:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <p className="font-pixel text-[14px]">
              Points: <span className={left > 0 ? "text-[#8fd3ff]" : ""}>{left}</span> / {talents.total}
            </p>
            <Button size="sm" variant="dark" onClick={reset} disabled={talents.spent === 0}>Reset ({talents.respecCost} 💠)</Button>
          </div>
          <TalentTree cls={hero.cls} level={hero.level} ranks={talents.ranks} pointsLeft={left} onSelect={setNode} selected={node?.id} />
          <p className="mt-2 text-[12px] text-[#c9c3b6]">1 point per level. Start at the center and grow outward: small nodes add stats, hexagons are big bonuses, and the large nodes unlock new abilities — the outermost one is each spec&apos;s huge capstone (Lv 10+). Mix specs freely.</p>
        </Panel>
      )}

      <Modal open={!!node} onClose={() => setNode(null)} title={node?.name ?? ""}>
        {node && talents && (
          <div className="space-y-3">
            <p className="font-pixel text-[12px]" style={{ color: specOf(hero.cls, node.spec)?.color }}>{specOf(hero.cls, node.spec)?.icon} {specOf(hero.cls, node.spec)?.name} · {node.type === "minor" ? "Minor" : node.type === "notable" ? "Notable" : node.type === "capstone" ? "Capstone ability" : "Ability"}</p>
            <p className="text-[15px]">{node.icon} {node.desc}</p>
            {node.effect.kind === "ability" && (() => {
              const ab = ABILITIES[(node.effect as { ability: string }).ability];
              return <p className="font-pixel text-[12px] text-[#8fd3ff]">{ab.mana} MP · {ab.cd}-turn cooldown{ab.counter ? " · counters charged attacks" : ""}</p>;
            })()}
            {talents.ranks[node.id] ? (
              <p className="font-pixel text-[13px] text-[#7be38a]">✓ Learned</p>
            ) : (() => {
              const why = canSpend(hero.cls, hero.level, talents.ranks, node.id);
              return (
                <>
                  {why && <p className="text-[13px] text-[#ffb3a8]">{why}</p>}
                  <Button block variant="blue" disabled={!!why} onClick={() => { void learn(node); setNode(null); }}>Learn (1 point)</Button>
                </>
              );
            })()}
          </div>
        )}
      </Modal>
    </div>
    </>
  );
}

