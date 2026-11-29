import { cn } from "@/components/ui";

/** First frame of a monster/pet sprite sheet (4 frames in a row), scaled to `size` px. */
export function PetSprite({ sprite, size = 48, className, label, locked }: { sprite: string; size?: number; className?: string; label?: string; locked?: boolean }) {
  return (
    <span
      role="img"
      aria-label={label}
      className={cn("pixelated inline-block", locked && "brightness-0 opacity-40", className)}
      style={{ width: size, height: size, backgroundImage: `url(/sprites/monsters/${sprite}.png)`, backgroundSize: `${size * 4}px ${size}px`, backgroundPosition: "0 0" }}
    />
  );
}
