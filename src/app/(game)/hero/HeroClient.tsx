"use client";
import { useEffect, useState } from "react";
import { PaperDoll, auraFor } from "@/components/game/PaperDoll";
import { useGame } from "@/components/game/GameContext";
import { Button, Modal, Panel, cn, useToast } from "@/components/ui";
import { CLASSES } from "@/lib/character/classes";
import type { CombatStats } from "@/lib/combat/stats";
import { ROW_LEVELS, TALENT_TREES, ULTIMATES, canSpend, type TalentNode, type TalentRanks } from "@/lib/combat/talents";
import { play } from "@/lib/client/sfx";
import type { PoseName } from "@/lib/sprites/hero-manifest";

interface TalentState { ranks: TalentRanks; total: number; spent: number; level: number }

const PREVIEW_POSES: { label: string; poses: PoseName[] }[] = [
  { label: "Idle", poses: [] },
  { label: "Attack", poses: ["attack0", "attack1", "attack2", "attack2"] },
  { label: "Cast", poses: ["cast0", "cast1", "cast1", "cast0"] },
];

export function HeroClient() {
  const { hero, refresh } = useGame();
  const toast = useToast();
  const [stats, setStats] = useState<CombatStats | null>(null);
  const [talents, setTalents] = useState<TalentState | null>(null);
  const [facing, setFacing] = useState<"left" | "right">("right");
  const [pose, setPose] = useState<PoseName | undefined>();
  const [node, setNode] = useState<TalentNode | null>(null);
  const def = CLASSES[hero.cls];
  const aura = auraFor(hero.gear);

  useEffect(() => {
    let alive = true;
    Promise.all([fetch("/api/items").then((r) => r.json()), fetch("/api/talents").then((r) => r.json())]).then(([inv, t]) => {
      if (!alive) return;
      setStats((inv as { stats: CombatStats }).stats);
      setTalents(t as TalentState);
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
    setStats((inv as { stats: CombatStats }).stats);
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

  const tree = TALENT_TREES[hero.cls];
  const left = talents ? talents.total - talents.spent : 0;

  return (
    <div className="space-y-2 px-3 pb-6 pt-3">
      {/* Preview stage */}
      <section aria-label="Hero preview" className="overflow-hidden rounded-[10px] border-4 border-[#24304d] bg-[#24304d] shadow-[0_4px_0_#141a2c]">
        <div className="flex items-center justify-between bg-[#2f3f66] px-3 py-1.5">
          <div>
            <p className="font-pixel text-[17px] text-white">{hero.name}</p>
            <p className="text-[12px] text-[#c8d4ff]">
              {def.icon} Lv {hero.level} {def.name}{hero.activeTitle ? ` · “${hero.activeTitle}”` : ""}
            </p>
          </div>
          {aura && (
            <span className={cn("border-2 border-[#140d08] px-2 py-0.5 font-pixel text-[11px] text-white", aura.kind === "mythic" ? "glow-mythic bg-[#b81f3a]" : "glow-legendary bg-[#d9731f]")}>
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

      {stats && (
        <Panel title="Stats" className="mt-10">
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
        </Panel>
      )}

      {talents && (
        <Panel title="Ability Tree" className="mt-10">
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
                        rank >= n.maxRank ? "border-gold-400 bg-[#5a4a20]" : rank > 0 ? "border-[#3f9bff] bg-[#1f3a66]" : available ? "border-[#8fd3ff] bg-[#2a2444] animate-pulse" : "border-[#3a3448] bg-[#1a1626]",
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
