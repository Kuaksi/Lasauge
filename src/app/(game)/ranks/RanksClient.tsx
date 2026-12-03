"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PaperDoll } from "@/components/game/PaperDoll";
import { Panel, cn } from "@/components/ui";
import { parseAppearance } from "@/lib/character/appearance";
import { CLASSES, CLASS_IDS, type ClassId } from "@/lib/character/classes";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";
import { TOTAL_STAGES, stageSpec } from "@/lib/combat/stages";

const BOSSES = Array.from({ length: TOTAL_STAGES }, (_, i) => stageSpec(i + 1));

interface Row { rank: number; name: string; cls: ClassId; level: number; score: number; appearance: unknown; gear: EquippedTiers }
interface Board { rows: Row[]; me: Row | null; myRank: number | null; total: number }

const TABS = [
  { kind: "today", label: "Today" },
  { kind: "week", label: "Week" },
  { kind: "alltime", label: "All-Time" },
  { kind: "stage", label: "Raids" },
] as const;

export function RanksClient() {
  const [kind, setKind] = useState<string>("today");
  const [board, setBoard] = useState<Board | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/leaderboard?kind=${kind}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((b) => alive && setBoard(b as Board));
    return () => {
      alive = false;
    };
  }, [kind]);
  const raid = kind.startsWith("raid:") ? BOSSES[Number(kind.slice(5)) - 1] : null;
  const unit = kind === "stage" ? "boss" : raid ? "turns" : "pts";
  return (
    <div className="px-3 pb-6 pt-3 lg:mx-auto lg:max-w-[880px]">
      <div role="tablist" aria-label="Leaderboards" className="flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <button key={t.kind} role="tab" aria-selected={kind === t.kind} onClick={() => { setBoard(null); setKind(t.kind); }} className={cn("btn-pixel px-2.5 py-1.5 text-[12px]", kind === t.kind ? "bg-gold-400 text-ink" : "bg-night-700 text-[#f4ecd8]")}>{t.label}</button>
        ))}
        {/* class boards and fastest-boss boards share one picker */}
        <select
          aria-label="More leaderboards"
          value={kind.startsWith("class:") || raid ? kind : ""}
          onChange={(e) => { if (e.target.value) { setBoard(null); setKind(e.target.value); } }}
          className={cn("btn-pixel w-[92px] px-1.5 py-1.5 font-pixel text-[12px]", kind.startsWith("class:") || raid ? "bg-gold-400 text-ink" : "bg-night-700 text-[#f4ecd8]")}
        >
          <option value="">More ▾</option>
          <optgroup label="Best of each class">
            {CLASS_IDS.map((c) => <option key={c} value={`class:${c}`}>{CLASSES[c].icon} {CLASSES[c].name}</option>)}
          </optgroup>
          <optgroup label="Fastest win vs a boss">
            {BOSSES.map((b) => <option key={b.id} value={`raid:${b.id}`}>{b.id}. {b.name}</option>)}
          </optgroup>
        </select>
      </div>
      <Panel title={kind === "today" ? "Today's Champions" : kind === "week" ? "This Week" : kind === "stage" ? "Furthest Boss Beaten" : raid ? `Fastest vs ${raid.name}` : kind.startsWith("class:") ? `${CLASSES[kind.slice(6) as ClassId].name} Legends` : "All-Time"} className="mt-10">
        {!board ? (
          <p className="text-center font-pixel text-gold-300">Loading…</p>
        ) : board.rows.length === 0 ? (
          <p className="text-center text-[14px]">Nobody here yet. Be the first!</p>
        ) : (
          <ol className="space-y-1">
            {[...board.rows, ...(board.me ? [board.me] : [])].map((r, i) => (
              <li key={`${r.name}-${i}`} className={cn("flex items-center gap-2 border-b-2 border-[#3a3448] py-1", i === board.rows.length && "mt-2 border-t-2 border-gold-400")}>
                <span className={cn("w-8 text-center font-pixel text-[15px]", r.rank === 1 ? "text-gold-300" : r.rank <= 3 ? "text-[#d8dde8]" : "text-[#c9c3b6]")}>{r.rank <= 3 ? ["🥇", "🥈", "🥉"][r.rank - 1] : r.rank}</span>
                <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full border-2 border-[#1d2224] bg-[#24304d]">
                  <span className="absolute -left-[75px] -top-[107px]"><PaperDoll appearance={parseAppearance(r.appearance)} cls={r.cls} gear={r.gear} scale={3} animate={false} label={r.name} /></span>
                </span>
                <Link href={`/u/${encodeURIComponent(r.name)}`} className="min-w-0 flex-1 truncate text-[15px] underline-offset-2 hover:underline">
                  {r.name} <span className="text-[12px] text-[#c9c3b6]">{CLASSES[r.cls].icon} Lv {r.level}</span>
                </Link>
                <span className="font-pixel text-[15px] text-gold-300">
                  {kind === "stage" ? <span className="text-[12px]">{BOSSES[r.score - 1]?.name ?? r.score} <span className="text-[10px] text-[#c9c3b6]">#{r.score}</span></span> : <>{r.score} <span className="text-[10px] text-[#c9c3b6]">{unit}</span></>}
                </span>
              </li>
            ))}
          </ol>
        )}
        {board && board.myRank === null && <p className="mt-2 text-center text-[12px] text-[#c9c3b6]">You&apos;re not on this board yet (only verified emails count).</p>}
      </Panel>
      <p className="mt-4 text-center text-[13px]"><Link className="text-gold-300 underline" href="/recap">📊 Yesterday&apos;s answer recap</Link></p>
    </div>
  );
}
