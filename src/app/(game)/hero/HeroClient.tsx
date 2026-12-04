"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PaperDoll, auraFor } from "@/components/game/PaperDoll";
import { PetSprite } from "@/components/game/PetSprite";
import { ItemIcon } from "@/components/game/ItemIcon";
import { useGame } from "@/components/game/GameContext";
import { RACES } from "@/lib/character/races";
import { Button, Panel, cn, useToast } from "@/components/ui";
import { CLASSES } from "@/lib/character/classes";
import { SLOTS, SLOT_META, type Slot } from "@/lib/game/config";
import { PET_GRADE_BY_ID, toPetGrade } from "@/lib/game/pets";
import { play } from "@/lib/client/sfx";
import type { PoseName } from "@/lib/sprites/hero-manifest";

interface Piece { id: string; name: string; slot: Slot; lore: string; set: string | null; mythic: boolean; equipped: boolean }
interface Pet { id: string; name: string; sprite: string; grade: string; following: boolean }
interface Wardrobe { pieces: Piece[]; pets: Pet[] }

const PREVIEW_POSES: { label: string; poses: PoseName[] }[] = [
  { label: "Idle", poses: [] },
  { label: "Attack", poses: ["attack0", "attack1", "attack2", "attack2"] },
  { label: "Cast", poses: ["cast0", "cast1", "cast1", "cast0"] },
];

/** Me: your hero, your Wardrobe (every cosmetic you own) and the pet that follows you. */
export function HeroClient() {
  const { hero, refresh } = useGame();
  const toast = useToast();
  const [facing, setFacing] = useState<"left" | "right">("right");
  const [pose, setPose] = useState<PoseName | undefined>();
  const [data, setData] = useState<Wardrobe | null>(null);
  const [slot, setSlot] = useState<Slot | "all">("all");
  const [busy, setBusy] = useState(false);
  const def = CLASSES[hero.cls];
  const aura = auraFor(hero.gear);

  useEffect(() => {
    let alive = true;
    fetch("/api/wardrobe")
      .then((r) => r.json())
      .then((w) => alive && setData(w as Wardrobe));
    return () => {
      alive = false;
    };
  }, []);

  function preview(poses: PoseName[]) {
    if (!poses.length) return setPose(undefined);
    play(poses[0].startsWith("cast") ? "spell" : "hit");
    poses.forEach((p, i) => setTimeout(() => setPose(p), i * 140));
    setTimeout(() => setPose(undefined), poses.length * 140 + 200);
  }

  async function post(body: object) {
    if (busy) return;
    setBusy(true);
    const res = await fetch("/api/wardrobe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const out = await res.json();
    setBusy(false);
    if (!res.ok) return toast(out.error ?? "Something went wrong.", "error");
    play("equip");
    setData(out as Wardrobe);
    void refresh();
  }

  const slotsOwned = SLOTS.filter((s) => data?.pieces.some((p) => p.slot === s));
  const shown = (data?.pieces ?? []).filter((p) => slot === "all" || p.slot === slot).sort((a, b) => Number(b.equipped) - Number(a.equipped) || a.slot.localeCompare(b.slot) || a.name.localeCompare(b.name));
  const worn = (data?.pieces ?? []).filter((p) => p.equipped);

  return (
    <div className="space-y-2 px-3 pb-6 pt-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6 lg:space-y-0 lg:px-0">
      <section aria-label="Hero preview" className="overflow-hidden rounded-[10px] border-4 border-[#24304d] bg-[#24304d] shadow-[0_4px_0_#141a2c] lg:col-start-1 lg:row-start-1">
        <div className="flex items-center justify-between gap-2 bg-[#2f3f66] px-3 py-1.5">
          <div className="min-w-0">
            <p className="truncate font-pixel text-[17px] text-white">{hero.name}</p>
            <p className="text-[12px] text-[#c8d4ff]">
              {RACES[hero.appearance.race].icon} {RACES[hero.appearance.race].name} · {def.icon} {def.name}
              {hero.activeTitle ? ` · “${hero.activeTitle}”` : ""}
            </p>
          </div>
          {aura && <span className="glow-mythic shrink-0 border-2 border-[#1d2224] bg-[#b81f3a] px-2 py-0.5 font-pixel text-[11px] text-white">{aura.name}</span>}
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
          {hero.pet && (
            <div className="absolute bottom-4 right-[18%]" title={hero.pet.name}>
              <PetSprite sprite={hero.pet.sprite} size={64} label={hero.pet.name} grade={hero.pet.grade} />
            </div>
          )}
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
        <div className="bg-[#2f3f66] px-2 pb-2">
          <Link href="/hero/edit" className="btn-pixel block w-full bg-gold-400 py-2 text-center font-pixel text-[14px] text-ink">✏ Change race, class &amp; look</Link>
        </div>
      </section>

      <Panel title={`Wardrobe${data ? ` · ${data.pieces.length}` : ""}`} className="mt-10 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0">
        <p className="text-[13px] text-[#c9c3b6]">Everything you own is just for looks. Tap a piece to wear it, tap it again to take it off. New pieces come from your daily quest and from raid kills.</p>
        {worn.length > 0 && (
          <p className="mt-2 text-[12px] text-[#9fe0a0]">Wearing: {worn.map((p) => p.name).join(" · ")}</p>
        )}
        <div role="tablist" aria-label="Slot" className="mt-3 flex flex-wrap gap-1">
          {(["all", ...slotsOwned] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={slot === s}
              onClick={() => setSlot(s)}
              className={cn("btn-pixel px-2 py-1 font-pixel text-[11px]", slot === s ? "bg-gold-400 text-ink" : "bg-night-700 text-[#f4ecd8]")}
            >
              {s === "all" ? "All" : `${SLOT_META[s].emoji} ${SLOT_META[s].label}`}
            </button>
          ))}
        </div>
        {!data ? (
          <p className="mt-3 text-[13px] text-[#c9c3b6]">Opening the wardrobe…</p>
        ) : shown.length === 0 ? (
          <p className="mt-3 text-[13px] text-[#c9c3b6]">Nothing here yet.</p>
        ) : (
          <ul className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-5">
            {shown.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={p.equipped}
                  title={`${p.name} (${SLOT_META[p.slot].label})${p.set ? ` · ${p.set}` : ""}\n${p.lore}`}
                  onClick={() => post(p.equipped ? { action: "wear", slot: p.slot } : { action: "wear", id: p.id })}
                  className={cn("relative flex w-full flex-col items-center gap-1 rounded p-1 focus-pixel", p.equipped ? "bg-[#2f6b3a]" : "bg-black/20 hover:bg-black/30")}
                >
                  <ItemIcon slot={p.slot} tier={p.mythic ? "mythic" : "lasauge"} cls={hero.cls} size={60} uniqueId={p.id} label={p.name} />
                  <span className="line-clamp-2 text-center text-[10px] leading-tight text-[#f4ecd8]">{p.name}</span>
                  {p.equipped && <span className="absolute right-0.5 top-0.5 border-2 border-[#1d2224] bg-[#3fd35c] px-1 font-pixel text-[9px] text-ink">ON</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={`Pets${data ? ` · ${data.pets.length}` : ""}`} className="mt-10 lg:col-start-1 lg:row-start-2">
        <p className="text-[13px] text-[#c9c3b6]">Pick the pet that follows you around town.</p>
        {data && data.pets.length === 0 && <p className="mt-2 text-[13px] text-[#c9c3b6]">No pets yet. Raid bosses and daily rewards can bring you one.</p>}
        {data && data.pets.length > 0 && (
          <ul className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-5">
            {data.pets.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={p.following}
                  title={`${p.name} · ${PET_GRADE_BY_ID[toPetGrade(p.grade)].label}`}
                  onClick={() => post({ action: "pet", petId: p.following ? null : p.id })}
                  className={cn("relative flex w-full flex-col items-center gap-1 rounded p-1 focus-pixel", p.following ? "bg-[#2f6b3a]" : "bg-black/20 hover:bg-black/30")}
                >
                  <PetSprite sprite={p.sprite} size={56} label={p.name} grade={toPetGrade(p.grade)} />
                  <span className="line-clamp-1 text-center text-[10px] text-[#f4ecd8]">{p.name}</span>
                  {p.following && <span className="absolute right-0.5 top-0.5 border-2 border-[#1d2224] bg-[#3fd35c] px-1 font-pixel text-[9px] text-ink">ON</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
