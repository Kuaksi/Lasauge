"use client";
import { PaperDoll } from "@/components/game/PaperDoll";
import type { Appearance } from "@/lib/character/appearance";
import type { ClassId } from "@/lib/character/classes";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";
import { vehicleSprite } from "@/lib/town/vehicles";

const FRAME = 64;

/** A hero in town: on foot, or seated in a vehicle (the vehicle's back layer behind the hero, its front layer over the legs). */
export function Rider({ appearance, cls, gear, scale, view, facing, riding, label }: {
  appearance: Appearance; cls: ClassId; gear: EquippedTiers; scale: number;
  view: "front" | "back" | "side"; facing: "left" | "right"; riding: string | null; label: string;
}) {
  const doll = <PaperDoll appearance={appearance} cls={cls} gear={gear} scale={scale} view={view} facing={view === "side" ? facing : "right"} animate={!riding} label={label} />;
  if (!riding) return doll;
  const size = FRAME * scale;
  const flip = view === "side" && facing === "left" ? "scaleX(-1)" : undefined;
  const img = (layer: "back" | "front") => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={vehicleSprite(riding, view, layer)} alt="" aria-hidden draggable={false} className="pixelated pointer-events-none absolute left-0 top-0 select-none" style={{ width: size, height: size, transform: flip }} />
  );
  return (
    <span className="relative inline-block" style={{ width: size, height: size }}>
      {img("back")}
      <span className="absolute left-0 top-0">{doll}</span>
      {img("front")}
    </span>
  );
}
