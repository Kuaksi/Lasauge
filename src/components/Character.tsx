"use client";

import Image from "next/image";
import { artUrl, type ArtKey, type Settings } from "@/lib/protocol";
import { PixelFace, PixelPerson, WorkingScene, type Look } from "./pixel";

type Art = Settings["art"];

/** A character's face: Gemini's drawing when there is one, otherwise the built-in pixel art. */
export function Face({ art, k, look, size, title }: { art: Art; k: ArtKey; look: Look; size: number; title?: string }) {
  const v = art[k];
  if (!v) return <PixelFace look={look} size={size} title={title} />;
  return (
    <Image
      src={artUrl(k, v)}
      alt={title ?? ""}
      width={size}
      height={size}
      unoptimized
      className="rounded-md border-2 border-[var(--line)] object-cover [image-rendering:pixelated]"
      style={{ width: size, height: size }}
    />
  );
}

/** A full-body character. */
export function Body({ art, k, look, size, title, className }: { art: Art; k: ArtKey; look: Look; size: number; title?: string; className?: string }) {
  const v = art[k];
  if (!v) return <PixelPerson look={look} size={size} title={title} className={className} />;
  return (
    <Image
      src={artUrl(k, v)}
      alt={title ?? ""}
      width={size}
      height={size}
      unoptimized
      className={`rounded-lg border-[3px] border-[var(--line)] object-cover [image-rendering:pixelated] ${className ?? ""}`}
      style={{ width: size, height: size }}
    />
  );
}

/** Lasauge at its computer while it works. */
export function Working({ art, look, size, label }: { art: Art; look: Look; size: number; label: string }) {
  const v = art["lasauge-working"];
  if (!v) return <WorkingScene look={look} size={size} label={label} />;
  return (
    <div className="relative">
      <Image
        src={artUrl("lasauge-working", v)}
        alt={label}
        width={size}
        height={Math.round((size * 3) / 4)}
        unoptimized
        className="bob rounded-lg border-[3px] border-[var(--line)] object-cover [image-rendering:pixelated]"
        style={{ width: size, height: Math.round((size * 3) / 4) }}
      />
      <span className="font-pixel absolute top-1 right-1 rounded bg-white px-1.5 text-sm text-black">
        <span className="pixel-dot d1">.</span>
        <span className="pixel-dot d2">.</span>
        <span className="pixel-dot d3">.</span>
      </span>
    </div>
  );
}
