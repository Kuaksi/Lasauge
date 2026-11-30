import { TierBadge, cn } from "@/components/ui";
import type { ClassId } from "@/lib/character/classes";
import { SLOT_META, TIER_BY_ID } from "@/lib/game/config";
import { STAT_LABELS, effectiveStats, type StatKey } from "@/lib/gear/items";
import type { ItemView } from "@/lib/server/run";
import { SET_BY_ID } from "@/lib/gear/sets";
import { LASAUGE_BY_ID, UNIQUE_BY_ID } from "@/lib/gear/uniques";
import { referenceFor } from "@/lib/gear/references";
import { ItemIcon } from "./ItemIcon";

export function statLines(item: Pick<ItemView, "stats" | "upgradeLevel" | "slot" | "tier" | "itemLevel">) {
  const s = effectiveStats(item);
  return (Object.keys(STAT_LABELS) as StatKey[]).filter((k) => s[k]).map((k) => ({ key: k, label: STAT_LABELS[k], value: s[k]! }));
}

export function ItemCard({ item, cls, compareTo, className }: { item: ItemView; cls: ClassId; compareTo?: ItemView | null; className?: string }) {
  const lines = statLines(item);
  const ref = item.tier === "epic" || item.tier === "legendary" ? referenceFor(item.name) : null;
  const other = compareTo ? Object.fromEntries(statLines(compareTo).map((l) => [l.key, l.value])) : null;
  return (
    <div className={cn("flex gap-3", className)}>
      <ItemIcon slot={item.slot} tier={item.tier} cls={cls} size={64} label={item.name} uniqueId={item.uniqueId ?? item.cosmeticId} />
      <div className="min-w-0 flex-1">
        <p className={cn("font-pixel text-[15px] leading-tight", item.tier === "epic" && "epic-text", item.tier === "legendary" && "legendary-text", item.tier === "mythic" && "mythic-text", item.tier === "lasauge" && "lasauge-text")} style={["epic", "legendary", "mythic", "lasauge"].includes(item.tier) ? undefined : { color: TIER_BY_ID[item.tier].color }}>
          {item.name}
          {item.upgradeLevel > 0 && <span className="text-gold-300"> +{item.upgradeLevel}</span>}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[#c9c3b6]">
          <TierBadge tier={item.tier} size="sm" /> {SLOT_META[item.slot].label} · iLvl {item.itemLevel} · Power {item.power}
        </p>
        <ul className="mt-1 grid grid-cols-2 gap-x-3 text-[13px]">
          {lines.map((l) => {
            const diff = other ? Math.round((l.value - (other[l.key] ?? 0)) * 10) / 10 : 0;
            return (
              <li key={l.key}>
                +{l.value} {l.label}
                {other && diff !== 0 && <span className={diff > 0 ? "text-[#7be38a]" : "text-[#ff8f8f]"}> ({diff > 0 ? "▲" : "▼"}{Math.abs(diff)})</span>}
              </li>
            );
          })}
          {other && Object.keys(other).filter((k) => !lines.some((l) => l.key === k)).map((k) => (
            <li key={k} className="text-[#ff8f8f]">▼{other[k]} {STAT_LABELS[k as StatKey]}</li>
          ))}
        </ul>
        {ref && (
          <p className={cn("mt-0.5 text-[12px] italic", item.tier === "legendary" ? "text-[#ffd27a]" : "text-[#d7b8ff]")}>
            “{ref.lore}” <span className="not-italic text-[#c9c3b6]">({ref.source})</span>
          </p>
        )}
        {item.uniqueEffect && <p className="mt-1 text-[13px] text-[#6ff7ff]">✦ {item.uniqueEffect}</p>}
        {item.cosmeticId && LASAUGE_BY_ID[item.cosmeticId] && (
          <p className="mt-0.5 text-[12px] italic text-[#ffe066]">Cosmetic only · {LASAUGE_BY_ID[item.cosmeticId].lore}</p>
        )}
        {item.uniqueId && UNIQUE_BY_ID[item.uniqueId] && (
          <p className="mt-0.5 text-[12px] italic text-[#d8cdb4]">One of a kind. {UNIQUE_BY_ID[item.uniqueId].lore}</p>
        )}
        {item.setId && SET_BY_ID[item.setId] && (
          <div className="mt-1 text-[12px] text-[#9fe0a0]">
            <p className="font-pixel">{SET_BY_ID[item.setId].name} set · {SET_BY_ID[item.setId].build} build</p>
            {SET_BY_ID[item.setId].bonuses.map((b) => (
              <p key={b.pieces} className="text-[#c9c3b6]">({b.pieces}) {b.text}</p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
