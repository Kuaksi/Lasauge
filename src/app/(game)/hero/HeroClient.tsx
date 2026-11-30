"use client";
import { useEffect, useState } from "react";
import { PaperDoll, auraFor } from "@/components/game/PaperDoll";
import { PetSprite } from "@/components/game/PetSprite";
import { TierBadge } from "@/components/ui";
import type { Tier } from "@/lib/game/config";
import { useGame } from "@/components/game/GameContext";
import { RACES, RACE_IDS, type RaceId } from "@/lib/character/races";
import { Button, Modal, Panel, cn, useToast } from "@/components/ui";
import { CLASSES } from "@/lib/character/classes";
import type { CombatStats } from "@/lib/combat/stats";

type SetRow = { id: string; name: string; build: string; count: number; bonuses: { pieces: number; text: string }[] };
import { ROW_LEVELS, TALENT_TREES, ULTIMATES, canSpend, type TalentNode, type TalentRanks } from "@/lib/combat/talents";
import { play } from "@/lib/client/sfx";
import type { PoseName } from "@/lib/sprites/hero-manifest";

interface PetRow { id: string; name: string; sprite: string; rarity: Tier; blurb: string; owned: boolean; power: { strike: number; hpPct: number; crit: number } }
interface TalentState { ranks: TalentRanks; total: number; spent: number; level: number }

const PREVIEW_POSES: { label: string; poses: PoseName[] }[] = [
  { label: "Idle", poses: [] },
  { label: "Attack", poses: ["attack0", "attack1", "attack2", "attack2"] },
  { label: "Cast", poses: ["cast0", "cast1", "cast1", "cast0"] },
];

export function HeroClient() {
  const { hero, refresh } = useGame();
  async function changeRace(race: RaceId) {
    if (race === hero.appearance.race) return;
    await fetch("/api/character", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ race }) });
    await refresh();
    const inv = await fetch("/api/items").then((r) => r.json());
    { setStats((inv as { stats: CombatStats }).stats); setSets((inv as { sets?: SetRow[] }).sets ?? []); }
  }
  const toast = useToast();
  const [stats, setStats] = useState<CombatStats | null>(null);
  const [sets, setSets] = useState<SetRow[]>([]);
  const [talents, setTalents] = useState<TalentState | null>(null);
  const [facing, setFacing] = useState<"left" | "right">("right");
  const [pose, setPose] = useState<PoseName | undefined>();
  const [node, setNode] = useState<TalentNode | null>(null);
  const [pets, setPets] = useState<{ activePetId: string | null; pets: PetRow[] } | null>(null);
  const [petInfo, setPetInfo] = useState<PetRow | null>(null);
  const def = CLASSES[hero.cls];
  const aura = auraFor(hero.gear);

  useEffect(() => {
    let alive = true;
    Promise.all([fetch("/api/items").then((r) => r.json()), fetch("/api/talents").then((r) => r.json()), fetch("/api/pets").then((r) => r.json())]).then(([inv, t, p]) => {
      if (!alive) return;
      { setStats((inv as { stats: CombatStats }).stats); setSets((inv as { sets?: SetRow[] }).sets ?? []); }
      setTalents(t as TalentState);
      setPets(p as { activePetId: string | null; pets: PetRow[] });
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
    const res = await fetch("/api/talents/reset", { method: "POST" });
    if (res.ok) {
      setTalents((await res.json()) as TalentState);
      toast("Ability points refunded.", "info");
      void refresh();
    }
  }

  async function choosePet(id: string | null) {
    const res = await fetch("/api/pets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ petId: id }) });
    if (!res.ok) return toast("Could not change pet.", "error");
    play("equip");
    setPets((p) => (p ? { ...p, activePetId: id } : p));
    setPetInfo(null);
    const inv = await fetch("/api/items").then((r) => r.json());
    { setStats((inv as { stats: CombatStats }).stats); setSets((inv as { sets?: SetRow[] }).sets ?? []); }
    void refresh();
  }

  const tree = TALENT_TREES[hero.cls];
  const left = talents ? talents.total - talents.spent : 0;

  return (
    <div className="space-y-2 px-3 pb-6 pt-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6 lg:space-y-0 lg:px-0">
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
            <span className={cn("border-2 border-[#1d2224] px-2 py-0.5 font-pixel text-[11px] text-white", aura.kind === "mythic" ? "glow-mythic bg-[#b81f3a]" : "glow-legendary bg-[#d9731f]")}>
              {aura.kind === "mythic" ? "✦ Mythic Aura" : "★ Legendary Aura"}
            </span>
          )}
        </div>
        <div className="relative flex h-[300px] items-end justify-center bg-[radial-gradient(ellipse_at_50%_85%,#ffffff_0%,#e8eefc_35%,#b9c8ef_70%,#8fa3d6_100%)]">
          <div aria-hidden className="absolute bottom-6 left-1/2 h-4 w-40 -translate-x-1/2 rounded-[50%] bg-[#6a7fb8]/50" />
          <div className="relative -mb-1">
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

      <Panel title="Race" className="mt-10 lg:col-start-1 lg:row-start-2">
        <div role="radiogroup" aria-label="Race" className="grid grid-cols-4 gap-1.5">
          {RACE_IDS.map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={hero.appearance.race === r}
              onClick={() => void changeRace(r)}
              className={cn("btn-pixel flex flex-col items-center px-1 py-1.5 text-[12px]", hero.appearance.race === r ? "bg-gold-400 text-ink" : "bg-night-700 text-[#f4ecd8]")}
            >
              <span aria-hidden className="text-[20px] leading-none">{RACES[r].icon}</span>
              {RACES[r].name}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[13px] text-[#9fe0a0]">✦ {RACES[hero.appearance.race].perk}</p>
      </Panel>

      {stats && (
        <Panel title="Stats" className="mt-10 lg:col-start-2 lg:row-start-1">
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

      {pets && (
        <Panel title="Pets" className="mt-10 lg:col-start-2 lg:row-start-2">
          <p className="mb-2 text-[12px] text-[#c9c3b6]">Rare daily answers can hatch pet eggs (7-day streaks too). Your active pet fights beside you every turn and gives a small HP and crit bonus.</p>
          <ul className="grid grid-cols-4 gap-1.5">
            {pets.pets.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setPetInfo(p)}
                  aria-label={p.owned ? `${p.name}, ${p.rarity}${pets.activePetId === p.id ? ", active" : ""}` : `Unknown ${p.rarity} pet, not hatched yet`}
                  className={cn("relative flex w-full flex-col items-center rounded border-[3px] bg-[#1a1626] p-1 focus-pixel", pets.activePetId === p.id ? "border-gold-400" : "border-[#3a3448]")}
                >
                  <PetSprite sprite={p.sprite} size={44} locked={!p.owned} />
                  <span className="mt-0.5 w-full truncate text-center font-pixel text-[9px]">{p.owned ? p.name : "???"}</span>
                  <span className="absolute right-0.5 top-0.5 h-2.5 w-2.5 border border-black" style={{ background: { common: "#c9c3b6", uncommon: "#3fd35c", rare: "#3f9bff", epic: "#b45cff", legendary: "#ff9a2e", mythic: "#ff4d5e", lasauge: "#ffd700" }[p.rarity] }} aria-hidden />
                  {pets.activePetId === p.id && <span className="absolute left-0.5 top-0.5 text-[10px]" aria-hidden>⭐</span>}
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-center text-[12px]">{pets.pets.filter((p) => p.owned).length}/{pets.pets.length} collected</p>
        </Panel>
      )}

      <Modal open={!!petInfo} onClose={() => setPetInfo(null)} title={petInfo?.owned ? petInfo.name : "Unknown pet"}>
        {petInfo && (
          <div className="space-y-3 text-center">
            <PetSprite sprite={petInfo.sprite} size={96} locked={!petInfo.owned} />
            <div><TierBadge tier={petInfo.rarity} /></div>
            {petInfo.owned ? (
              <>
                <p className="text-[14px]">{petInfo.blurb}</p>
                <p className="font-pixel text-[12px] text-[#8fd3ff]">Strikes for {Math.round(petInfo.power.strike * 100)}% attack · +{Math.round(petInfo.power.hpPct * 100)}% HP · +{petInfo.power.crit}% crit</p>
                {pets?.activePetId === petInfo.id ? (
                  <Button block variant="dark" onClick={() => choosePet(null)}>Send to rest</Button>
                ) : (
                  <Button block variant="green" onClick={() => choosePet(petInfo.id)}>Make active</Button>
                )}
              </>
            ) : (
              <p className="text-[14px]">Not hatched yet. Give rarer daily answers for a better chance at a {petInfo.rarity} egg!</p>
            )}
          </div>
        )}
      </Modal>

      {talents && (
        <Panel title="Ability Tree" className="mt-10 lg:col-span-2 lg:row-start-3">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-pixel text-[14px]">
              Points: <span className={left > 0 ? "text-[#8fd3ff]" : ""}>{left}</span> / {talents.total}
            </p>
            <Button size="sm" variant="dark" onClick={reset} disabled={talents.spent === 0}>Reset</Button>
          </div>
          <div className="grid grid-cols-[28px_1fr_1fr_1fr] gap-1.5">
            <span />
            {def.skills.map((s) => (
              <span key={s.name} className="text-center font-pixel text-[11px] leading-tight text-gold-300">{s.name}</span>
            ))}
            {ROW_LEVELS.map((lvl, row) => (
              <Row key={row} lvl={lvl}>
                {[0, 1, 2].map((b) => {
                  const n = tree.find((x) => x.branch === b && x.row === row)!;
                  const rank = talents.ranks[n.id] ?? 0;
                  const lockedByLevel = hero.level < n.reqLevel;
                  const available = !canSpend(hero.cls, hero.level, talents.ranks, n.id);
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => setNode(n)}
                      aria-label={`${n.name}, rank ${rank} of ${n.maxRank}${lockedByLevel ? `, unlocks at level ${n.reqLevel}` : ""}`}
                      className={cn(
                        "relative flex aspect-square flex-col items-center justify-center border-[3px] text-[22px] focus-pixel",
                        rank >= n.maxRank ? "border-gold-400 bg-[#5a4a20]" : rank > 0 ? "border-[#3f9bff] bg-[#1f3a66]" : available ? "border-[#8fd3ff] bg-[#3a4447] animate-pulse" : "border-[#3a3448] bg-[#1a1626]",
                        lockedByLevel && "opacity-40 grayscale",
                        n.effect.kind === "unlock" && "rounded-full",
                      )}
                    >
                      <span aria-hidden>{n.icon}</span>
                      <span className="absolute bottom-0 right-0.5 font-pixel text-[10px] text-white [text-shadow:1px_1px_0_#000]">{rank}/{n.maxRank}</span>
                    </button>
                  );
                })}
              </Row>
            ))}
          </div>
          <p className="mt-3 text-[12px] text-[#c9c3b6]">
            Earn 1 point per level. Rows unlock at levels {ROW_LEVELS.join(", ")}. The bottom of the middle branch unlocks your 4th ability, {ULTIMATES[hero.cls].icon} {ULTIMATES[hero.cls].name}.
          </p>
        </Panel>
      )}

      <Modal open={!!node} onClose={() => setNode(null)} title={node?.name ?? ""}>
        {node && talents && (
          <div className="space-y-3">
            <p className="text-[15px]">{node.icon} {node.desc}</p>
            <p className="font-pixel text-[13px] text-[#c9c3b6]">Rank {talents.ranks[node.id] ?? 0}/{node.maxRank} · Requires Lv {node.reqLevel}</p>
            {(() => {
              const why = canSpend(hero.cls, hero.level, talents.ranks, node.id);
              return (
                <>
                  {why && <p className="text-[13px] text-[#ffb3a8]">{why}</p>}
                  <Button block variant="blue" disabled={!!why} onClick={() => learn(node)}>Learn (1 point)</Button>
                </>
              );
            })()}
          </div>
        )}
      </Modal>
    </div>
  );
}

function Row({ lvl, children }: { lvl: number; children: React.ReactNode }) {
  return (
    <>
      <span className="flex items-center justify-center font-pixel text-[10px] text-[#c9c3b6]">Lv{lvl}</span>
      {children}
    </>
  );
}
