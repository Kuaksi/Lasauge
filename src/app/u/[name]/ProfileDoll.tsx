"use client";
import { PaperDoll } from "@/components/game/PaperDoll";
import type { Appearance } from "@/lib/character/appearance";
import type { ClassId } from "@/lib/character/classes";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";

export function ProfileDoll(props: { appearance: Appearance; cls: ClassId; gear: EquippedTiers; name: string }) {
  return <PaperDoll appearance={props.appearance} cls={props.cls} gear={props.gear} scale={4} label={`${props.name}'s hero`} />;
}
