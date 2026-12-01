import { cn } from "@/components/ui";
import type { PetGrade } from "@/lib/game/pets";

/**
 * First frame of a monster/pet sprite sheet (4 frames in a row), scaled to `size` px.
 * `grade` adds a rarity aura around the pet: none for Common, coloured glows up to a cycling rainbow for Mythic.
 */
export function PetSprite({ sprite, size = 48, className, label, locked, grade }: { sprite: string; size?: number; className?: string; label?: string; locked?: boolean; grade?: PetGrade }) {
  const style = { width: size, height: size, backgroundImage: `url(/sprites/monsters/${sprite}.png)`, backgroundSize: `${size * 4}px ${size}px`, backgroundPosition: "0 0" };
  const aura = !locked && grade && grade !== "common";
  return (
    <span role="img" aria-label={label} className={cn("pixelated relative inline-block", className)} style={{ width: size, height: size }}>
      {/* the aura: a glowing silhouette right behind the pet */}
      {aura && <span aria-hidden className={cn("pixelated pet-aura absolute inset-0", `pet-aura-${grade}`)} style={{ ...style, ["--aura-r" as string]: `${Math.max(2, Math.round(size / 16))}px` }} />}
      <span aria-hidden className={cn("pixelated absolute inset-0", locked && "brightness-0 opacity-40")} style={style} />
    </span>
  );
}
