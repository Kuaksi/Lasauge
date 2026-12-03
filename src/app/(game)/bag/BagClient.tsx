"use client";
import { FUNNY_COSMETICS, GIFT_COSMETICS, LASAUGE_ITEMS, PERSONAL_COSMETICS, SHOP_COSMETICS } from "@/lib/gear/uniques";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ItemCard } from "@/components/game/ItemCard";
import { ItemIcon } from "@/components/game/ItemIcon";
import { PaperDoll } from "@/components/game/PaperDoll";
import { useGame } from "@/components/game/GameContext";
import { Button, Modal, cn, useToast } from "@/components/ui";
import type { ClassId } from "@/lib/character/classes";
import type { CombatStats } from "@/lib/combat/stats";
import { GEAR, SLOT_META, TIER_RANK, type Slot, type Tier } from "@/lib/game/config";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";
import { play } from "@/lib/client/sfx";
import type { ItemView } from "@/lib/server/run";

interface Inventory {
  cls: ClassId;
  level: number;
  gold: number;
  essence: number;
  bagSize: number;
  items: ItemView[];
  stats: CombatStats;
}

/** Equipment layout around the hero (4 columns; the hero fills the middle of rows 2–3). */
const LAYOUT: (Slot | "doll" | "stats")[][] = [
  ["cape", "helmet", "amulet", "ring"],
  ["weapon", "doll", "doll", "chest"],
  ["offhand", "doll", "doll", "pants"],
  ["gloves", "boots", "belt", "stats"],
];

const SORTS = { newest: "Newest", power: "Power", tier: "Rarity", slot: "Slot" } as const;

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "Something went wrong.");
  return data as T;
}

const DOLL_SCALE = 4;

export function BagClient() {
  const { hero, refresh } = useGame();
  const toast = useToast();
  const [inv, setInv] = useState<Inventory | null>(null);
  const [selected, setSelected] = useState<ItemView | null>(null);
  const [sort, setSort] = useState<keyof typeof SORTS>("newest");
  const [salvageMode, setSalvageMode] = useState(false);
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"gear" | "cosmetics">("gear");

  const load = useCallback(async () => {
    const res = await fetch("/api/items", { cache: "no-store" });
    if (res.ok) setInv((await res.json()) as Inventory);
  }, []);
  useEffect(() => {
    let alive = true;
    fetch("/api/items", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Inventory>) : null))
      .then((d) => alive && d && setInv(d));
    return () => {
      alive = false;
    };
  }, []);

  // real gear per slot; LASAUGE! cosmetics are worn on top and stay listed in the bag (marked "worn")
  const equipped = useMemo(() => new Map(inv?.items.filter((i) => i.equipped && i.tier !== "lasauge").map((i) => [i.slot, i]) ?? []), [inv]);
  const cosmetics = useMemo(() => inv?.items.filter((i) => i.equipped && i.tier === "lasauge") ?? [], [inv]);
  /** every LASAUGE! cosmetic the hero owns (they live in their own collection, not the gear bag) */
  const ownedCosmetics = useMemo(() => inv?.items.filter((i) => i.tier === "lasauge") ?? [], [inv]);
  const bag = useMemo(() => {
    const xs = inv?.items.filter((i) => !i.equipped && i.tier !== "lasauge") ?? [];
    const sorted = [...xs];
    if (sort === "power") sorted.sort((a, b) => b.power - a.power);
    if (sort === "tier") sorted.sort((a, b) => TIER_RANK[b.tier] - TIER_RANK[a.tier] || b.power - a.power);
    if (sort === "slot") sorted.sort((a, b) => a.slot.localeCompare(b.slot) || b.power - a.power);
    return sorted;
  }, [inv, sort]);

  if (!inv) return <p className="p-6 text-center font-pixel text-gold-300">Opening your bag…</p>;
  const gear: EquippedTiers = {
    ...Object.fromEntries([...equipped.entries()].map(([s, i]) => [s, i.uniqueId ? `${i.tier}@${i.uniqueId}` : i.tier])),
    ...Object.fromEntries(cosmetics.map((i) => [i.slot, `lasauge@${i.cosmeticId}`])),
  };

  async function act(fn: () => Promise<unknown>, sound: Parameters<typeof play>[0], msg?: string) {
    setBusy(true);
    try {
      await fn();
      play(sound);
      if (msg) toast(msg, "success");
      await Promise.all([load(), refresh()]);
      setSelected(null);
    } catch (e) {
      toast((e as Error).message, "error");
    }
    setBusy(false);
  }

  async function salvageMarked() {
    const ids = [...marked];
    await act(async () => {
      const r = await post<{ salvaged: number; essence: number }>("/api/items/salvage", { itemIds: ids });
      toast(`Salvaged ${r.salvaged} items for ${r.essence} 💠`, "success");
    }, "salvage");
    setMarked(new Set());
    setSalvageMode(false);
  }

  function markBelow(tier: Tier) {
    setMarked(new Set(bag.filter((i) => TIER_RANK[i.tier] <= TIER_RANK[tier]).map((i) => i.id)));
  }

  const sel = selected ? inv.items.find((i) => i.id === selected.id) ?? null : null;
  const selEquipped = sel ? equipped.get(sel.slot) : undefined;
  const locked = (slot: Slot) => inv.level < SLOT_META[slot].unlockLevel;
  /** cosmetics have no stats, so any of them can be worn at any level */
  const lockedFor = (it: { slot: Slot; tier: string }) => it.tier !== "lasauge" && locked(it.slot);
  const overfull = bag.length > inv.bagSize;

  return (
    <div className="px-2 pt-3 lg:grid lg:grid-cols-[460px_minmax(0,1fr)] lg:items-start lg:gap-6 lg:px-0">
      <div className="frame-parchment lg:sticky lg:top-24">
        {/* currency header like a ledger */}
        <div className="mb-2 grid grid-cols-2 gap-x-4 border-b-2 border-dashed border-[#b9c5c9] pb-1.5 font-pixel text-[15px]">
          <div className="flex justify-between"><span className="text-[#9b3b2c]">Gold</span><span>{inv.gold}</span></div>
          <div className="flex justify-between"><span className="text-[#2a4f7a]">Essence</span><span>{inv.essence}</span></div>
        </div>

        {/* equipment around the hero */}
        <div className="grid grid-cols-4 gap-1.5" style={{ gridTemplateRows: "repeat(4, 72px)" }}>
          {LAYOUT.flatMap((row, r) =>
            row.map((cell, c) => {
              if (cell === "doll") {
                if (r !== 1 || c !== 1) return null;
                return (
                  <div key="doll" className="relative col-span-2 row-span-2 overflow-hidden rounded-full bg-[radial-gradient(circle,#f3e4c0_55%,transparent_70%)]">
                    {/* the hero sits low in its 64-px frame (body centre ≈ x32, y48): shift so it's centred in the circle */}
                    <div className="absolute" style={{ left: `calc(50% - ${32 * DOLL_SCALE}px)`, top: `calc(50% - ${47 * DOLL_SCALE}px)` }}>
                      <PaperDoll appearance={hero.appearance} cls={inv.cls} gear={gear} scale={DOLL_SCALE} label={`${hero.name} wearing your gear`} />
                    </div>
                  </div>
                );
              }
              if (cell === "stats") {
                return (
                  <div key="stats" className="flex flex-col items-center justify-center text-center font-pixel text-[11px] leading-tight text-[#6b4426]">
                    <span>POWER</span>
                    <span className="text-[18px] text-ink">{inv.stats.power}</span>
                    <span>ARMOR {Math.round(inv.stats.armor)}</span>
                  </div>
                );
              }
              const it = equipped.get(cell);
              return (
                <button
                  key={cell}
                  type="button"
                  onClick={() => it && setSelected(it)}
                  disabled={!it}
                  aria-label={it ? `${SLOT_META[cell].label}: ${it.name}` : locked(cell) ? `${SLOT_META[cell].label} slot, unlocks at level ${SLOT_META[cell].unlockLevel}` : `${SLOT_META[cell].label} slot, empty`}
                  className="flex items-center justify-center rounded-[6px] border-[3px] border-[#c7a56e] bg-[#dde5e8] shadow-[inset_0_-3px_0_#c7a56e] focus-pixel"
                >
                  {it ? (
                    <ItemIcon slot={cell} tier={it.tier} cls={inv.cls} size={60} label={it.name} uniqueId={it.uniqueId} badge={it.upgradeLevel ? <span className="font-pixel text-[11px] text-gold-300 [text-shadow:1px_1px_0_#000]">+{it.upgradeLevel}</span> : undefined} />
                  ) : (
                    <span className="flex flex-col items-center text-[#b89a6a]">
                      <span className="text-[26px] opacity-60 grayscale" aria-hidden>{SLOT_META[cell].emoji}</span>
                      {locked(cell) && <span className="font-pixel text-[10px]">🔒 Lv{SLOT_META[cell].unlockLevel}</span>}
                    </span>
                  )}
                </button>
              );
            }),
          )}
        </div>
      </div>

      {/* right column on PC: tabs + gear bag / cosmetics collection, next to the equipment */}
      <div className="min-w-0">
      <div role="tablist" aria-label="Bag sections" className="mt-3 flex gap-1.5 lg:mt-0">
        {(["gear", "cosmetics"] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("btn-pixel px-3 py-1.5 font-pixel text-[13px]", tab === t ? "bg-gold-400 text-ink" : "bg-night-700 text-[#f4ecd8]")}>
            {t === "gear" ? `🎒 Gear ${bag.length}/${inv.bagSize}` : `✨ Cosmetics ${ownedCosmetics.length}`}
          </button>
        ))}
      </div>

      {tab === "cosmetics" && (
        <div className="frame-parchment mt-2">
          <h2 className="font-pixel text-[16px]">LASAUGE! collection</h2>
          <p className="mb-2 text-[12px] text-[#6b4426]">Cosmetics don&apos;t change your stats or use bag space. Some are hidden around town…</p>
          <ul className="grid grid-cols-5 gap-1.5">
            {[...LASAUGE_ITEMS, ...[...GIFT_COSMETICS, ...PERSONAL_COSMETICS, ...FUNNY_COSMETICS, ...SHOP_COSMETICS].filter((g) => ownedCosmetics.some((i) => i.cosmeticId === g.id))].map((u) => {
              const it = ownedCosmetics.find((i) => i.cosmeticId === u.id);
              return (
                <li key={u.id}>
                  <button
                    type="button"
                    disabled={!it}
                    onClick={() => it && setSelected(it)}
                    aria-label={it ? `${u.name}${it.equipped ? ", worn" : ""}` : "Not found yet"}
                    className={cn("relative flex aspect-square w-full flex-col items-center justify-center rounded-[6px] focus-pixel", it ? "glow-lasauge bg-[#2a1f3d]" : "bg-[#dde5e8]")}
                  >
                    {it ? (
                      <ItemIcon slot={it.slot} tier={it.tier} cls={inv.cls} size={60} label={it.name} uniqueId={it.cosmeticId} />
                    ) : (
                      <span className="font-pixel text-[22px] text-[#9aa3b5]" aria-hidden>?</span>
                    )}
                    {it?.equipped && <span className="absolute bottom-0 left-1/2 -translate-x-1/2 rounded bg-k-blue px-1 font-pixel text-[10px] text-white">worn</span>}
                  </button>
                  <p className="mt-0.5 truncate text-center font-pixel text-[10px]">{it ? u.name : "???"}</p>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* bag */}
      {tab === "gear" && <div className="frame-parchment mt-2">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-pixel text-[16px]">
            Gear <span className={cn("text-[13px]", overfull ? "text-[#b3261e]" : "text-[#6b4426]")}>{bag.length}/{inv.bagSize}</span>
          </h2>
          <div className="flex gap-1.5">
            <select aria-label="Sort bag" value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)} className="border-2 border-[#1d2224] bg-[#ffffff] px-1 py-1 font-pixel text-[12px]">
              {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <Button size="sm" variant={salvageMode ? "red" : "wood"} onClick={() => { setSalvageMode(!salvageMode); setMarked(new Set()); }}>
              {salvageMode ? "Cancel" : "Salvage"}
            </Button>
          </div>
        </div>
        {overfull && <p className="mb-2 text-[13px] text-[#b3261e]">Your bag is over capacity — salvage some items. (New drops are never lost.)</p>}
        {salvageMode && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[12px]">
            <span>Select:</span>
            <Button size="sm" variant="dark" onClick={() => markBelow("common")}>Commons</Button>
            <Button size="sm" variant="dark" onClick={() => markBelow("uncommon")}>≤ Uncommon</Button>
            <Button size="sm" variant="dark" onClick={() => markBelow("rare")}>≤ Rare</Button>
          </div>
        )}
        <ul className="grid grid-cols-5 gap-1.5 lg:grid-cols-6 xl:grid-cols-8">
          {Array.from({ length: Math.max(inv.bagSize, bag.length) }, (_, i) => {
            const it = bag[i];
            if (!it) return <li key={`empty-${i}`} className="aspect-square rounded-[6px] border-[3px] border-dashed border-[#b9c5c9] bg-[#dde5e8]/60" aria-hidden />;
            const isMarked = marked.has(it.id);
            const cosmetic = it.tier === "lasauge";
            const better = !cosmetic && (equipped.get(it.slot)?.power ?? -1) < it.power && !locked(it.slot);
            return (
              <li key={it.id}>
                <button
                  type="button"
                  className={cn("relative flex aspect-square w-full items-center justify-center rounded-[6px] bg-[#dde5e8] focus-pixel", isMarked && "outline-[3px] outline-[#b3261e]")}
                  aria-label={`${it.name}${better ? ", upgrade" : ""}`}
                  aria-pressed={salvageMode ? isMarked : undefined}
                  onClick={() => {
                    if (salvageMode) {
                      const next = new Set(marked);
                      if (isMarked) next.delete(it.id);
                      else next.add(it.id);
                      setMarked(next);
                    } else setSelected(it);
                  }}
                >
                  <ItemIcon slot={it.slot} tier={it.tier} cls={inv.cls} size={60} label={it.name} uniqueId={it.uniqueId ?? it.cosmeticId} />
                  {cosmetic && it.equipped && <span className="absolute bottom-0 left-1/2 -translate-x-1/2 rounded bg-k-blue px-1 font-pixel text-[10px] text-white">worn</span>}
                  {better && <span className="absolute right-0.5 top-0 font-pixel text-[13px] text-[#2f9e4a] [text-shadow:1px_1px_0_#fff]" aria-hidden>⬆</span>}
                  {isMarked && <span className="absolute inset-0 flex items-center justify-center bg-[#b3261e]/40 text-[24px] text-white" aria-hidden>✕</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {salvageMode && (
          <Button block variant="red" className="mt-3" disabled={!marked.size || busy} onClick={salvageMarked}>
            Salvage {marked.size} for {bag.filter((i) => marked.has(i.id)).reduce((s, i) => s + GEAR.salvageValue[i.tier] + i.upgradeLevel * 5, 0)} 💠
          </Button>
        )}
      </div>}
      </div>

      <Modal open={!!sel} onClose={() => setSelected(null)} title={sel?.equipped ? "Equipped" : sel && lockedFor(sel) ? `Unlocks at Lv ${SLOT_META[sel.slot].unlockLevel}` : sel && selEquipped && sel.power > selEquipped.power ? "UPGRADE! ⬆" : "Item"}>
        {sel && (
          <div className="space-y-3">
            <ItemCard item={sel} cls={inv.cls} compareTo={!sel.equipped ? selEquipped : null} />
            {!sel.equipped && selEquipped && <p className="text-[12px] text-[#c9c3b6]">Compared with: {selEquipped.name} (Power {selEquipped.power})</p>}
            {sel.tier === "lasauge" ? (
              <div className="space-y-2">
                <p className="text-[13px] text-[#c9c3b6]">Cosmetic: worn over your gear, so your stats don&apos;t change.</p>
                {sel.equipped ? (
                  <Button block variant="dark" disabled={busy} onClick={() => act(() => post("/api/items/unequip", { itemId: sel.id }), "equip")}>Take off</Button>
                ) : (
                  <Button block disabled={busy} onClick={() => act(() => post("/api/items/equip", { itemId: sel.id }), "equip", "Looking good!")}>Wear it</Button>
                )}
              </div>
            ) : sel.equipped ? (
              <div className="space-y-2">
                {sel.upgradeLevel < GEAR.maxUpgrade ? (
                  <Button block variant="blue" disabled={busy || inv.essence < GEAR.upgradeCost(sel.upgradeLevel, sel.itemLevel)} onClick={() => act(() => post("/api/items/upgrade", { itemId: sel.id }), "upgrade", `Upgraded to +${sel.upgradeLevel + 1}!`)}>
                    Upgrade to +{sel.upgradeLevel + 1} · {GEAR.upgradeCost(sel.upgradeLevel, sel.itemLevel)} 💠
                  </Button>
                ) : (
                  <p className="text-center font-pixel text-gold-300">Fully upgraded (+10)</p>
                )}
                <p className="text-[12px] text-[#c9c3b6]">Each upgrade adds +6% to all of this item&apos;s stats.</p>
                <Button block variant="dark" disabled={busy} onClick={() => act(() => post("/api/items/unequip", { itemId: sel.id }), "equip")}>Unequip</Button>
              </div>
            ) : (
              <div className="flex gap-2">
                <Button variant="red" disabled={busy} onClick={() => act(() => post("/api/items/salvage", { itemIds: [sel.id] }), "salvage", `+${GEAR.salvageValue[sel.tier] + sel.upgradeLevel * 5} 💠 Essence`)}>
                  Salvage
                </Button>
                <Button block variant="green" disabled={busy || locked(sel.slot)} onClick={() => act(() => post("/api/items/equip", { itemId: sel.id }), "equip", `Equipped ${sel.name}`)}>
                  {locked(sel.slot) ? `Unlocks at Lv ${SLOT_META[sel.slot].unlockLevel}` : "Equip"}
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
