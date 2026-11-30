import type { ReactNode } from "react";
import type { Tier } from "@/lib/game/config";
import { cn } from "./cn";

export interface ItemFrameProps {
  tier: Tier | "empty";
  children?: ReactNode;
  size?: number;
  className?: string;
  label?: string;
  badge?: ReactNode;
}

/** Tier-colored square frame for an item icon. */
export function ItemFrame({ tier, children, size = 64, className, label, badge }: ItemFrameProps) {
  return (
    <div
      className={cn(
        "item-frame relative flex items-center justify-center pixelated",
        tier === "epic" && "glow-epic",
        tier === "legendary" && "glow-legendary shine-legendary",
        tier === "mythic" && "glow-mythic",
        tier === "lasauge" && "glow-lasauge",
        className,
      )}
      data-tier={tier}
      style={{ width: size, height: size }}
      title={label}
    >
      {children}
      {badge && <span className="absolute -right-2 -top-2">{badge}</span>}
    </div>
  );
}
