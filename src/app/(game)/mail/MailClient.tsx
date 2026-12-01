"use client";
import { useEffect, useState } from "react";
import { useGame } from "@/components/game/GameContext";
import { ItemCard } from "@/components/game/ItemCard";
import { Button, Panel, TierBadge, cn } from "@/components/ui";
import type { Tier } from "@/lib/game/config";
import { play } from "@/lib/client/sfx";
import type { ItemView } from "@/lib/server/run";

interface Letter {
  id: string; from: string; subject: string; body: string; createdAt: string; read: boolean; claimed: boolean;
  attachment: { tier: Tier; name: string; slot: string | null; count: number } | null;
}

/** Your mailbox: letters from the game (gifts and rewards to claim). */
export function MailClient() {
  const { hero, refresh } = useGame();
  const [mail, setMail] = useState<Letter[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [claimed, setClaimed] = useState<Record<string, ItemView[]>>({});
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/mail", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { mail: Letter[] }) => alive && setMail(d.mail));
    return () => {
      alive = false;
    };
  }, []);

  async function openLetter(l: Letter) {
    setOpen(open === l.id ? null : l.id);
    if (!l.read) {
      setMail((m) => m?.map((x) => (x.id === l.id ? { ...x, read: true } : x)) ?? m);
      await fetch(`/api/mail/${l.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "read" }) });
      void refresh();
    }
  }
  async function claim(l: Letter) {
    setErr(null);
    const r = await fetch(`/api/mail/${l.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "claim" }) });
    const d = (await r.json().catch(() => ({}))) as { items?: ItemView[]; error?: string };
    if (!r.ok || !d.items) return setErr(d.error ?? "Could not claim.");
    play("levelUp");
    setClaimed((c) => ({ ...c, [l.id]: d.items! }));
    setMail((m) => m?.map((x) => (x.id === l.id ? { ...x, claimed: true } : x)) ?? m);
    void refresh();
  }

  return (
    <div className="px-3 pb-6 pt-3 lg:mx-auto lg:max-w-[760px]">
      <h1 className="mb-3 font-pixel text-2xl text-gold-300">📬 Mail</h1>
      {!mail ? (
        <p className="text-center font-pixel text-gold-300">Loading…</p>
      ) : mail.length === 0 ? (
        <Panel><p className="text-center text-[14px]">No letters yet. Gifts and rewards will arrive here.</p></Panel>
      ) : (
        <ul className="space-y-2">
          {mail.map((l) => (
            <li key={l.id} className={cn("frame-wood", !l.read && "outline-3 outline-gold-400")}>
              <button type="button" onClick={() => void openLetter(l)} className="flex w-full items-center gap-3 text-left">
                <span aria-hidden className="text-[26px]">{l.attachment && !l.claimed ? "🎁" : l.read ? "✉️" : "💌"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-pixel text-[15px] text-gold-300">{l.subject}</span>
                  <span className="block text-[12px] text-[#c9c3b6]">From {l.from} · {new Date(l.createdAt).toLocaleDateString()}</span>
                </span>
                {!l.read && <span className="rounded bg-[#d6453c] px-1.5 font-pixel text-[11px] text-white">NEW</span>}
              </button>
              {open === l.id && (
                <div className="mt-3 space-y-3 border-t-2 border-[#1d2224]/40 pt-3">
                  <p className="whitespace-pre-line text-[15px] leading-snug text-[#f4ecd8]">{l.body}</p>
                  {l.attachment && (
                    claimed[l.id] ? (
                      <div className="space-y-2">
                        {claimed[l.id].map((it) => <ItemCard key={it.id} item={it} cls={hero.cls} className="pop-in" />)}
                        {claimed[l.id].some((it) => it.tier === "lasauge") && <p className="font-pixel text-[12px] text-[#9fe0a0]">Wear them from the ✨ Cosmetics tab in your Bag — they don&apos;t change your stats.</p>}
                      </div>
                    ) : l.claimed ? (
                      <p className="font-pixel text-[13px] text-[#9fe0a0]">✔ Claimed — it&apos;s in your bag.</p>
                    ) : (
                      <div className="flex items-center gap-3 rounded border-2 border-[#1d2224] bg-black/20 p-2">
                        <span aria-hidden className="text-[28px]">🎁</span>
                        <span className="flex-1">
                          <span className="block font-pixel text-[14px]">{l.attachment.name}</span>
                          <TierBadge tier={l.attachment.tier} size="sm" />
                        </span>
                        <Button onClick={() => void claim(l)}>Claim</Button>
                      </div>
                    )
                  )}
                  {err && <p role="alert" className="text-[13px] text-[#ffb3a8]">{err}</p>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
