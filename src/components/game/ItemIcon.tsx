/* eslint-disable @next/next/no-img-element */
import { ItemFrame } from "@/components/ui";
import type { ClassId } from "@/lib/character/classes";
import type { Slot, Tier } from "@/lib/game/config";
import { itemIconUrl } from "@/lib/sprites/hero-manifest";

export function ItemIcon({ slot, tier, cls, size = 64, label, badge, uniqueId }: { slot: Slot; tier: Tier; cls: ClassId; size?: number; label?: string; badge?: React.ReactNode; uniqueId?: string | null }) {
  // icons are 24×24 pixel art: scale by whole steps so pixels stay crisp
  const inner = Math.max(24, Math.floor((size - 12) / 24) * 24);
  return (
    <ItemFrame tier={tier} size={size} label={label} badge={badge}>
      <img src={uniqueId ? `/sprites/icons/unique-${uniqueId}.png` : itemIconUrl(slot, tier, cls)} alt={label ?? ""} width={inner} height={inner} className="pixelated" draggable={false} />
    </ItemFrame>
  );
}
