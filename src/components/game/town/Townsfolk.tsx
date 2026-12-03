"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PaperDoll } from "@/components/game/PaperDoll";
import { PetSprite } from "@/components/game/PetSprite";
import { cn } from "@/components/ui";
import type { Appearance } from "@/lib/character/appearance";
import type { ClassId } from "@/lib/character/classes";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";
import type { PetGrade } from "@/lib/game/pets";
import { PLAZA, ROADS, TILE } from "@/lib/town/layout";
import { canStand, findPath, moveWithCollision, nearestWalkable, type Pt } from "@/lib/town/walk";

export interface Folk {
  id: string; rank: number; name: string; cls: ClassId; level: number;
  appearance: Appearance; gear: EquippedTiers; title: string | null;
  pet: { sprite: string; grade: PetGrade; name: string } | null;
}

/** strolling pace, tiles per second (slower than you running) */
const STROLL = 2.1;
const MEDAL = ["🥇", "🥈", "🥉"];

/** a random spot on the plaza or a street */
function randomSpot(): Pt | null {
  const areas = [PLAZA, PLAZA, PLAZA, ...ROADS.filter((r) => r.w * r.h >= 20)];
  for (let i = 0; i < 20; i++) {
    const a = areas[Math.floor(Math.random() * areas.length)];
    const p = nearestWalkable(a.x + Math.floor(Math.random() * a.w), a.y + Math.floor(Math.random() * a.h));
    if (p) return { x: p.x + 0.5, y: p.y + 0.75 };
  }
  return null;
}

interface Walker { pos: Pt; pet: Pt; path: Pt[] | null; waitUntil: number }
type View = { look: "front" | "back" | "side"; facing: "left" | "right"; moving: boolean };

/** The leaderboard's top 10 stroll around town. Tap one to see who it is. */
export function Townsfolk({ S, hide }: { S: number; hide?: Set<string> }) {
  const [folk, setFolk] = useState<Folk[]>([]);
  const [views, setViews] = useState<Record<string, View>>({});
  const [picked, setPicked] = useState<string | null>(null);
  const els = useRef<Record<string, HTMLDivElement | null>>({});
  const petEls = useRef<Record<string, HTMLDivElement | null>>({});
  const scaleRef = useRef(S);
  useEffect(() => {
    scaleRef.current = S;
  }, [S]);

  useEffect(() => {
    let alive = true;
    fetch("/api/town/folk", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { folk: [] }))
      .then((d: { folk: Folk[] }) => alive && setFolk(d.folk ?? []))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!folk.length) return;
    const now0 = performance.now();
    const walkers: Record<string, Walker> = {};
    const shown: Record<string, View> = {};
    for (const f of folk) {
      const p = randomSpot() ?? { x: 32, y: 26 };
      walkers[f.id] = { pos: p, pet: { x: p.x - 0.9, y: p.y }, path: null, waitUntil: now0 + Math.random() * 4000 };
      shown[f.id] = { look: "front", facing: "right", moving: false };
    }
    let raf = 0;
    let last = now0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = TILE * scaleRef.current, s = scaleRef.current;
      let changed = false;
      for (const f of folk) {
        const w = walkers[f.id];
        let vx = 0, vy = 0;
        if (!w.path && now >= w.waitUntil) {
          const dest = randomSpot();
          const p = dest && findPath(w.pos, dest);
          w.path = p && p.length ? p.slice(0, 40) : null;
          if (!w.path) w.waitUntil = now + 1500;
        }
        // drop reached waypoints, then walk to the next one this same frame (a still frame flashes the front sprite)
        while (w.path?.length && Math.hypot(w.path[0].x - w.pos.x, w.path[0].y - w.pos.y) < 0.12) {
          w.path.shift();
          if (!w.path.length) {
            w.path = null;
            w.waitUntil = now + 2000 + Math.random() * 6000;
          }
        }
        if (w.path?.length) {
          const wp = w.path[0];
          const dx = wp.x - w.pos.x, dy = wp.y - w.pos.y;
          const d = Math.hypot(dx, dy);
          vx = dx / d;
          vy = dy / d;
          const before = w.pos;
          w.pos = moveWithCollision(before, vx * STROLL * dt, vy * STROLL * dt);
          if (w.pos.x === before.x && w.pos.y === before.y) {
            w.path = null;
            w.waitUntil = now + 800;
          }
        }
        if (!canStand(w.pos)) {
          const n = nearestWalkable(Math.floor(w.pos.x), Math.floor(w.pos.y));
          if (n) w.pos = { x: n.x + 0.5, y: n.y + 0.75 };
        }
        const moving = vx !== 0 || vy !== 0;
        const v = shown[f.id];
        const look: View["look"] = moving ? (Math.abs(vy) > Math.abs(vx) * 1.1 ? (vy < 0 ? "back" : "front") : "side") : v.look === "back" ? "back" : "front";
        const facing: View["facing"] = moving && Math.abs(vx) > 0.2 ? (vx < 0 ? "left" : "right") : v.facing;
        if (look !== v.look || facing !== v.facing || moving !== v.moving) {
          shown[f.id] = { look, facing, moving };
          changed = true;
        }
        // pet trots a step behind
        const back = moving ? { x: w.pos.x - vx * 1.1, y: w.pos.y - vy * 1.1 } : w.pet;
        w.pet = { x: w.pet.x + (back.x - w.pet.x) * Math.min(1, dt * 6), y: w.pet.y + (back.y - w.pet.y) * Math.min(1, dt * 6) };
        const el = els.current[f.id];
        if (el) {
          el.style.transform = `translate3d(${Math.round(w.pos.x * t - 32 * s)}px, ${Math.round(w.pos.y * t - 61 * s)}px, 0)`;
          el.style.zIndex = String(Math.round(w.pos.y * 10));
        }
        const pe = petEls.current[f.id];
        if (pe) {
          pe.style.transform = `translate3d(${Math.round(w.pet.x * t - 8 * s)}px, ${Math.round(w.pet.y * t - 16 * s)}px, 0)`;
          pe.style.zIndex = String(Math.round(w.pet.y * 10));
        }
      }
      if (changed) setViews({ ...shown });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [folk]);

  const sel = folk.find((f) => f.id === picked) ?? null;
  return (
    <>
      {folk.filter((f) => !hide?.has(f.id)).map((f) => {
        const v = views[f.id] ?? { look: "front", facing: "right", moving: false };
        return (
          <div key={f.id}>
            {f.pet && (
              <div ref={(el) => { petEls.current[f.id] = el; }} className="pointer-events-none absolute left-0 top-0">
                <span className={cn("bob inline-block", v.facing === "right" && "-scale-x-100")}>
                  <PetSprite sprite={f.pet.sprite} size={16 * S} grade={f.pet.grade} label={`${f.name}'s pet ${f.pet.name}`} />
                </span>
              </div>
            )}
            <div ref={(el) => { els.current[f.id] = el; }} className="absolute left-0 top-0" style={{ transform: "translate3d(-999px,-999px,0)" }}>
              <span
                className="pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-[#1d2224]/75 px-1 font-pixel text-white"
                style={{ top: 22 * S, fontSize: S >= 4 ? 13 : 10 }}
              >
                {MEDAL[f.rank - 1] ?? `#${f.rank}`} {f.name}
              </span>
              <button
                type="button"
                data-no-walk
                aria-label={`#${f.rank} ${f.name}, level ${f.level}`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setPicked(picked === f.id ? null : f.id)}
                className={cn("block cursor-pointer", v.moving && "walk-bob")}
              >
                <PaperDoll appearance={f.appearance} cls={f.cls} gear={f.gear} scale={S} view={v.look} facing={v.look === "side" ? v.facing : "right"} animate={false} label={`${f.name} walking in town`} />
              </button>
            </div>
          </div>
        );
      })}
      {sel && createPortal(<FolkCard f={sel} onClose={() => setPicked(null)} />, document.body)}
    </>
  );
}

export function FolkCard({ f, onClose }: { f: Pick<Folk, "name" | "title" | "level" | "cls"> & { rank?: number; live?: boolean; riding?: string | null }; onClose: () => void }) {
  return (
    <div data-no-walk className="pop-in fixed inset-x-3 top-28 z-[1200] mx-auto max-w-[340px] rounded-[10px] border-4 border-[#1d2224] bg-[#2a2f31] p-3 text-white shadow-[0_5px_0_#1d2224]" onPointerDown={(e) => e.stopPropagation()}>
      <div className="flex items-start gap-2">
        <span className="text-[28px] leading-none">{f.rank ? (MEDAL[f.rank - 1] ?? "🏅") : f.riding ? "🛺" : "🧭"}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-pixel text-[17px] text-gold-300">{f.name}</p>
          {f.title && <p className="truncate font-pixel text-[12px] text-[#b9e6ff]">“{f.title}”</p>}
          <p className="text-[13px] text-[#c9c3b6]">{f.rank ? `#${f.rank} on the all-time board · ` : ""}Lv {f.level} <span className="capitalize">{f.cls}</span></p>
          {f.live && <p className="text-[12px] text-[#9fe0a0]">● In town right now{f.riding ? " · cruising in their Caponera" : ""}</p>}
        </div>
        <button type="button" aria-label="Close" onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded bg-black/30">✕</button>
      </div>
      <Link href={`/u/${encodeURIComponent(f.name)}`} className="btn-pixel mt-2 block bg-k-yellow px-3 py-1.5 text-center font-pixel text-[14px] text-ink">
        View profile
      </Link>
    </div>
  );
}
