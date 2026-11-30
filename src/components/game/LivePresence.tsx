"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LIVE } from "@/lib/live/config";
import { play } from "@/lib/client/sfx";

/** Heartbeat (marks you online) + a pop-up when a friend invites you to a live duel. */
export function LivePresence() {
  const path = usePathname();
  const [invites, setInvites] = useState<{ id: string; from: string }[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    const beat = () => {
      if (document.visibilityState !== "visible") return;
      void fetch("/api/presence", { method: "POST" })
        .then(async (r) => (r.ok ? ((await r.json()) as { liveInvites: { id: string; from: string }[] }) : null))
        .then((d) => {
          if (!alive || !d) return;
          setInvites((prev) => {
            if (d.liveInvites.some((x) => !prev.some((p) => p.id === x.id))) play("levelUp");
            return d.liveInvites;
          });
        })
        .catch(() => {});
    };
    beat();
    // check more often on the arena so invites pop up fast
    const iv = setInterval(beat, path.startsWith("/arena") ? 5000 : LIVE.heartbeatMs);
    document.addEventListener("visibilitychange", beat);
    return () => {
      alive = false;
      clearInterval(iv);
      document.removeEventListener("visibilitychange", beat);
    };
  }, [path]);
  const show = invites.filter((i) => !dismissed.includes(i.id) && !path.includes(i.id));
  if (!show.length) return null;
  const inv = show[0];
  return (
    <div role="alertdialog" aria-labelledby="live-invite-title" className="pop-in fixed inset-x-3 top-24 z-[300] mx-auto max-w-[420px] rounded-[12px] border-4 border-[#1d2224] bg-[#2f3f66] p-3 pt-2 text-center shadow-[0_6px_0_#141a2c]">
      <div className="flex items-center justify-between">
        <span className="font-pixel text-[12px] uppercase tracking-wide text-[#9fc3ff]">📨 Duel invite</span>
        <button type="button" aria-label="Close invite" onClick={() => setDismissed((d) => [...d, inv.id])} className="btn-pixel flex h-8 w-8 items-center justify-center bg-night-700 font-pixel text-[16px] text-white">✕</button>
      </div>
      <p id="live-invite-title" className="mt-1 font-pixel text-[16px] text-white">⚡ {inv.from} challenges you to a live trivia duel!</p>
      <p className="mt-1 text-[13px] leading-snug text-[#d6def0]">You both answer the same 5 questions at the same time. Rarest answer wins each round.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setDismissed((d) => [...d, inv.id])} className="btn-pixel bg-night-700 py-2.5 font-pixel text-[14px] text-[#f4ecd8]">Not now</button>
        <Link href={`/arena/live/${inv.id}`} onClick={() => setDismissed((d) => [...d, inv.id])} className="btn-pixel bg-k-green py-2.5 font-pixel text-[14px] text-white">▶ Join duel</Link>
      </div>
      <p className="mt-2 text-[11px] text-[#9aa7c0]">“Join duel” opens the duel screen. “Not now” just closes this.</p>
    </div>
  );
}
