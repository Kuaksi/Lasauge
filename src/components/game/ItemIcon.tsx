/* eslint-disable @next/next/no-img-element */
import { ItemFrame } from "@/components/ui";
import type { ClassId } from "@/lib/character/classes";
import type { Slot, Tier } from "@/lib/game/config";
import { itemIconUrl } from "@/lib/sprites/hero-manifest";

export function ItemIcon({ slot, tier, cls, size = 64, label, badge }: { slot: Slot; tier: Tier; cls: ClassId; size?: number; label?: string; badge?: React.ReactNode }) {
  const inner = Math.round((size - 20) / 16) * 16 || 16;
  return (
    <ItemFrame tier={tier} size={size} label={label} badge={badge}>
      <img src={itemIconUrl(slot, tier, cls)} alt={label ?? ""} width={inner} height={inner} className="pixelated" draggable={false} />
    </ItemFrame>
  );
}
