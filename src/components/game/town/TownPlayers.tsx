"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PetSprite } from "@/components/game/PetSprite";
import { cn } from "@/components/ui";
import type { Appearance } from "@/lib/character/appearance";
import type { ClassId } from "@/lib/character/classes";
import type { PetGrade } from "@/lib/game/pets";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";
import { TILE } from "@/lib/town/layout";
import type { Pt } from "@/lib/town/walk";
import { Rider } from "./Rider";
import { FolkCard } from "./Townsfolk";

export type TownLook = "front" | "back" | "side-left" | "side-right";
export interface TownPlayer {
  id: string; name: string; cls: ClassId; level: number; title: string | null;
  appearance: Appearance; gear: EquippedTiers; riding: string | null;
  pet: { sprite: string; grade: PetGrade; name: string } | null;
  x: number; y: number; look: TownLook; moving: boolean;
}

export const splitLook = (l: TownLook) => ({ view: l.startsWith("side") ? ("side" as const) : (l as "front" | "back"), facing: l === "side-left" ? ("left" as const) : ("right" as const) });

/** A speech bubble over a hero's head (anchored to the 64-px hero frame). */
export function Bubble({ text, S, high }: { text: string; S: number; high?: boolean }) {
  return (
    <span
      className="pop-in pointer-events-none absolute left-1/2 z-[2] w-max max-w-[180px] -translate-x-1/2 -translate-y-full break-words rounded-[8px] border-2 border-[#1d2224] bg-white px-2 py-1 text-center text-[12px] font-semibold leading-tight text-ink shadow-[0_2px_0_#1d2224]"
      style={{ top: (high ? 12 : 19) * S }}
    >
      {text}
    </span>
  );
}

/** Other players who are in town right now, at their real positions (smoothed between updates). */
export function TownPlayers({ S, players, bubbles }: { S: number; players: TownPlayer[]; bubbles: Record<string, string> }) {
  const els = useRef<Record<string, HTMLDivElement | null>>({});
  const petEls = useRef<Record<string, HTMLDivElement | null>>({});
  const shown = useRef<Record<string, { pos: Pt; pet: Pt }>>({});
  const targets = useRef<Record<string, Pt>>({});
  const scaleRef = useRef(S);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    scaleRef.current = S;
  }, [S]);
  useEffect(() => {
    const t: Record<string, Pt> = {};
    for (const p of players) t[p.id] = { x: p.x, y: p.y };
    targets.current = t;
  }, [players]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = scaleRef.current, t = TILE * s;
      for (const [id, goal] of Object.entries(targets.current)) {
        let cur = shown.current[id];
        // first sight (or a long jump, e.g. came out of a building): appear right there
        if (!cur || Math.hypot(goal.x - cur.pos.x, goal.y - cur.pos.y) > 6) cur = shown.current[id] = { pos: { ...goal }, pet: { x: goal.x - 0.9, y: goal.y } };
        const k = Math.min(1, dt * 5);
        cur.pos = { x: cur.pos.x + (goal.x - cur.pos.x) * k, y: cur.pos.y + (goal.y - cur.pos.y) * k };
        const dx = goal.x - cur.pos.x, dy = goal.y - cur.pos.y, d = Math.hypot(dx, dy);
        const back = d > 0.05 ? { x: cur.pos.x - (dx / d) * 1.1, y: cur.pos.y - (dy / d) * 1.1 } : cur.pet;
        cur.pet = { x: cur.pet.x + (back.x - cur.pet.x) * Math.min(1, dt * 4), y: cur.pet.y + (back.y - cur.pet.y) * Math.min(1, dt * 4) };
        const el = els.current[id];
        if (el) {
          el.style.transform = `translate3d(${Math.round(cur.pos.x * t - 32 * s)}px, ${Math.round(cur.pos.y * t - 61 * s)}px, 0)`;
          el.style.zIndex = String(Math.round(cur.pos.y * 10));
        }
        const pe = petEls.current[id];
        if (pe) {
          pe.style.transform = `translate3d(${Math.round(cur.pet.x * t - 8 * s)}px, ${Math.round(cur.pet.y * t - 16 * s)}px, 0)`;
          pe.style.zIndex = String(Math.round(cur.pet.y * 10));
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const sel = players.find((p) => p.id === picked) ?? null;
  return (
    <>
      {players.map((p) => {
        const { view, facing } = splitLook(p.look);
        return (
          <div key={p.id}>
            {p.pet && !p.riding && (
              <div ref={(el) => { petEls.current[p.id] = el; }} className="pointer-events-none absolute left-0 top-0" style={{ transform: "translate3d(-999px,-999px,0)" }}>
                <span className={cn("bob inline-block", facing === "right" && "-scale-x-100")}>
                  <PetSprite sprite={p.pet.sprite} size={16 * S} grade={p.pet.grade} label={`${p.name}'s pet ${p.pet.name}`} />
                </span>
              </div>
            )}
            <div ref={(el) => { els.current[p.id] = el; }} className="absolute left-0 top-0" style={{ transform: "translate3d(-999px,-999px,0)" }}>
              <span className="pointer-events-none absolute left-1/2 z-[1] -translate-x-1/2 whitespace-nowrap rounded bg-[#1d6b2c]/85 px-1 font-pixel text-white" style={{ top: (p.riding ? 15 : 22) * S, fontSize: S >= 4 ? 13 : 10 }}>
                ● {p.name}
              </span>
              {bubbles[p.id] && <Bubble text={bubbles[p.id]} S={S} high={!!p.riding} />}
              <button
                type="button"
                data-no-walk
                aria-label={`${p.name}, in town now`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setPicked(picked === p.id ? null : p.id)}
                className={cn("block cursor-pointer", p.moving && (p.riding ? "ride-rumble" : "walk-bob"))}
              >
                <Rider appearance={p.appearance} cls={p.cls} gear={p.gear} scale={S} view={view} facing={facing} riding={p.riding} label={`${p.name} in town`} />
              </button>
            </div>
          </div>
        );
      })}
      {sel && createPortal(<FolkCard f={{ ...sel, live: true }} onClose={() => setPicked(null)} />, document.body)}
    </>
  );
}
