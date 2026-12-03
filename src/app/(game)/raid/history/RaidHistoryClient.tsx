"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Panel } from "@/components/ui";
import { CLASSES, type ClassId } from "@/lib/character/classes";

interface Row { weekKey: string; kind: string; boss: string; status: string; killDay: number | null; mvp: string | null; killer: string | null; players: { name: string; cls: ClassId; damage: number; support: number }[] }
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function RaidHistoryClient() {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    void fetch("/api/raid/history").then((r) => r.json()).then((d) => setRows(d as Row[]));
  }, []);
  return (
    <div className="space-y-4 px-3 pb-8 pt-3 lg:px-0">
      <p><Link href="/raid" className="font-pixel text-[13px] text-[#8fd3ff] underline">← This week&apos;s raid</Link></p>
      {!rows ? <p className="text-center font-pixel">Loading…</p> : rows.map((r) => (
        <Panel key={`${r.weekKey}-${r.kind}`} title={r.kind === "event" ? `Event · ${r.boss}` : r.kind === "daily" ? `Daily · ${r.weekKey}` : `Week of ${r.weekKey}`} className="mt-8">
          <p className="font-pixel text-[15px]">{r.boss} — {r.status === "killed" ? `💀 killed on ${DAYS[r.killDay ?? 0]}` : r.status === "escaped" ? "🏃 escaped" : "⚔ in progress"}</p>
          {r.killer && <p className="text-[13px]">Kill Shot: <b>{r.killer}</b>{r.mvp && <> · MVP: <b>{r.mvp}</b> 👑</>}</p>}
          <ul className="mt-2 space-y-0.5 text-[13px]">
            {r.players.map((p) => (
              <li key={p.name} className="flex justify-between border-b border-[#3a3448]">
                <span>{CLASSES[p.cls].icon} {p.name}</span>
                <span className="font-pixel">{p.damage.toLocaleString("en-US")}{p.support ? ` · ${p.support}✨` : ""}</span>
              </li>
            ))}
          </ul>
        </Panel>
      ))}
    </div>
  );
}
