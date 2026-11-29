import { TIER_BY_ID, type Tier } from "@/lib/game/config";
import { cn } from "./cn";

/** Tier label with glyph + color (never color alone). */
export function TierBadge({ tier, className, size = "md" }: { tier: Tier; className?: string; size?: "sm" | "md" | "lg" }) {
  const def = TIER_BY_ID[tier];
  const sizes = { sm: "text-[10px] px-1.5 py-0.5", md: "text-[12px] px-2 py-1", lg: "text-[18px] px-3 py-1.5" };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-pixel border-2 border-[#140d08] leading-none",
        sizes[size],
        tier === "mythic" && "glow-mythic",
        tier === "legendary" && "glow-legendary",
        className,
      )}
      style={{ backgroundColor: def.color, color: tier === "common" || tier === "uncommon" ? "#140d08" : "#fff", textShadow: tier === "common" || tier === "uncommon" ? "none" : "1px 1px 0 #140d08" }}
    >
      <span aria-hidden>{def.glyph}</span>
      {def.label}
    </span>
  );
}
