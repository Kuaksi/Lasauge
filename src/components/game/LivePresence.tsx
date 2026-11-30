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
    <div role="alertdialog" aria-label="Live duel invite" className="pop-in fixed inset-x-3 top-24 z-[300] mx-auto max-w-[420px] rounded-[12px] border-4 border-[#1d2224] bg-[#2f3f66] p-3 text-center shadow-[0_6px_0_#141a2c]">
      <p className="font-pixel text-[15px] text-white">⚡ {inv.from} wants a LIVE trivia duel!</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Link href={`/arena/live/${inv.id}`} onClick={() => setDismissed((d) => [...d, inv.id])} className="btn-pixel bg-k-green py-2 font-pixel text-[14px] text-white">Join</Link>
        <button type="button" onClick={() => setDismissed((d) => [...d, inv.id])} className="btn-pixel bg-night-700 py-2 font-pixel text-[14px] text-[#f4ecd8]">Later</button>
      </div>
    </div>
  );
}
