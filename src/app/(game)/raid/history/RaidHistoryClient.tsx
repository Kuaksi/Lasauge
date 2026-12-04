"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Panel } from "@/components/ui";
import { CLASSES, type ClassId } from "@/lib/character/classes";

interface Row { number: number; boss: string; reward: { name: string; kind: string }; days: number | null; killedAt: string | null; mvp: string | null; killer: string | null; players: { name: string; cls: ClassId; damage: number }[] }

export function RaidHistoryClient() {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    void fetch("/api/raid/history").then((r) => r.json()).then((d) => setRows(d as Row[]));
  }, []);
  return (
    <div className="space-y-4 px-3 pb-8 pt-3 lg:px-0">
      <p><Link href="/raid" className="font-pixel text-[13px] text-[#8fd3ff] underline">← The raid boss</Link></p>
      {!rows ? (
        <p className="text-center font-pixel">Loading…</p>
      ) : rows.length === 0 ? (
        <Panel><p className="text-center text-[14px]">No boss has fallen yet. Go hit the current one!</p></Panel>
      ) : (
        rows.map((r) => (
          <Panel key={r.number} title={`#${r.number} · ${r.boss}`} className="mt-8">
            <p className="font-pixel text-[14px]">💀 Killed {r.killedAt ? new Date(r.killedAt).toLocaleDateString() : ""}{r.days ? ` · took ${r.days} day${r.days === 1 ? "" : "s"}` : ""}</p>
            <p className="text-[13px]">Reward: <b>{r.reward.name}</b>{r.reward.kind === "pet" ? " (pet)" : ""}</p>
            {r.killer && <p className="text-[13px]">Kill Shot: <b>{r.killer}</b>{r.mvp && <> · MVP: <b>{r.mvp}</b> 👑</>}</p>}
            <ul className="mt-2 space-y-0.5 text-[13px]">
              {r.players.map((p) => (
                <li key={p.name} className="flex justify-between border-b border-[#3a3448]">
                  <span>{CLASSES[p.cls].icon} {p.name}</span>
                  <span className="font-pixel">{p.damage.toLocaleString("en-US")}</span>
                </li>
              ))}
            </ul>
          </Panel>
        ))
      )}
    </div>
  );
}
