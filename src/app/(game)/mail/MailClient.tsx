"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useGame } from "@/components/game/GameContext";
import { ItemIcon } from "@/components/game/ItemIcon";
import { PaperDoll } from "@/components/game/PaperDoll";
import { Button, Panel, TierBadge, cn } from "@/components/ui";
import type { Tier } from "@/lib/game/config";
import { play } from "@/lib/client/sfx";
import type { CosmeticView } from "@/lib/server/mail";

interface Letter {
  id: string; from: string; subject: string; body: string; createdAt: string; read: boolean; claimed: boolean;
  attachment: {
    tier: Tier; name: string; slot: string | null; count: number;
    choices?: { set: string; pieces: { id: string; name: string; slot: string }[] }[];
    chosen?: string | null;
    vehicle?: string;
  } | null;
}

/** Pick exactly one cosmetic set: each shown on your own hero. */
function SetChooser({ letter, onClaim }: { letter: Letter; onClaim: (set: string) => Promise<void> }) {
  const { hero } = useGame();
  const [pick, setPick] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const choices = letter.attachment?.choices ?? [];
  return (
    <div className="space-y-3">
      <p className="font-pixel text-[13px] text-gold-300">Tap a set to preview it. You can only take ONE.</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {choices.map((c) => {
          const gear = Object.fromEntries(c.pieces.map((p) => [p.slot, `lasauge@${p.id}`]));
          const on = pick === c.set;
          return (
            <button
              key={c.set}
              type="button"
              aria-pressed={on}
              onClick={() => { setPick(c.set); setSure(false); play("select"); }}
              className={cn("flex flex-col items-center rounded border-4 bg-black/25 p-1.5 text-center", on ? "border-gold-400 bg-gold-400/15" : "border-[#1d2224]")}
            >
              <PaperDoll appearance={hero.appearance} cls={hero.cls} gear={gear} scale={2} animate={on} label={`${hero.name} wearing the ${c.set} set`} />
              <span className="mt-1 font-pixel text-[13px] leading-tight text-gold-300">{c.set}</span>
              <span className="text-[11px] text-[#c9c3b6]">{c.pieces.length} pieces</span>
            </button>
          );
        })}
      </div>
      {pick && (
        <div className="space-y-2 rounded border-2 border-[#1d2224] bg-black/20 p-2">
          <p className="font-pixel text-[14px]">{pick}</p>
          <ul className="text-[13px] text-[#e8e1d0]">
            {choices.find((c) => c.set === pick)!.pieces.map((p) => <li key={p.id}>• {p.name} <span className="text-[#9a9486]">({p.slot})</span></li>)}
          </ul>
          {!sure ? (
            <Button className="w-full" onClick={() => setSure(true)}>Choose {pick}</Button>
          ) : (
            <div className="space-y-2">
              <p className="text-[13px] text-[#ffd98a]">Sure? The other sets will be gone for good.</p>
              <div className="flex gap-2">
                <Button variant="dark" className="flex-1" onClick={() => setSure(false)}>Back</Button>
                <Button className="flex-1" disabled={busy} onClick={async () => { setBusy(true); await onClaim(pick); setBusy(false); }}>Yes, take it!</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Your mailbox: letters from the game (gifts and rewards to claim). */
export function MailClient() {
  const { hero, refresh } = useGame();
  const [mail, setMail] = useState<Letter[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [claimed, setClaimed] = useState<Record<string, CosmeticView[]>>({});
  const [rides, setRides] = useState<Record<string, string>>({});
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
  async function claim(l: Letter, set?: string) {
    setErr(null);
    const r = await fetch(`/api/mail/${l.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "claim", set }) });
    const d = (await r.json().catch(() => ({}))) as { items?: CosmeticView[]; vehicle?: { id: string; name: string }; error?: string };
    if (!r.ok || !d.items) return setErr(d.error ?? "Could not claim.");
    play("levelUp");
    setClaimed((c) => ({ ...c, [l.id]: d.items! }));
    if (d.vehicle) setRides((v) => ({ ...v, [l.id]: d.vehicle!.name }));
    setMail((m) => m?.map((x) => (x.id === l.id ? { ...x, claimed: true, attachment: x.attachment && { ...x.attachment, chosen: set ?? null } } : x)) ?? m);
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
                    rides[l.id] ? (
                      <div className="pop-in space-y-2 rounded border-2 border-[#1d2224] bg-black/20 p-3 text-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/sprites/icons/caponera.png" alt="" className="pixelated mx-auto h-24 w-24" />
                        <p className="font-pixel text-[15px] text-gold-300">{rides[l.id]} is yours!</p>
                        <p className="text-[13px]">It&apos;s parked in town. Hop in with the 🛺 button on the town map — everyone in town will see you ride.</p>
                        <Link href="/hub" className="btn-pixel inline-block bg-k-yellow px-4 py-2 font-pixel text-[14px] text-ink">Go to town</Link>
                      </div>
                    ) : claimed[l.id] ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap justify-center gap-2">
                          {claimed[l.id].map((it) => (
                            <div key={it.id} className="pop-in flex w-20 flex-col items-center gap-1">
                              <ItemIcon slot={it.slot} tier="lasauge" cls={hero.cls} size={60} uniqueId={it.id} label={it.name} />
                              <span className="text-center text-[11px] leading-tight">{it.name}</span>
                            </div>
                          ))}
                        </div>
                        <p className="font-pixel text-[12px] text-[#9fe0a0]">{claimed[l.id].length ? "Wear them from your Wardrobe (🧙 Me)." : "You already had everything in this letter."}</p>
                      </div>
                    ) : l.claimed ? (
                      <p className="font-pixel text-[13px] text-[#9fe0a0]">✔ Claimed{l.attachment.chosen ? ` the ${l.attachment.chosen} set` : ""} — it&apos;s in your Wardrobe.</p>
                    ) : l.attachment.choices ? (
                      <SetChooser letter={l} onClaim={(set) => claim(l, set)} />
                    ) : (
                      <div className="flex items-center gap-3 rounded border-2 border-[#1d2224] bg-black/20 p-2">
                        <span aria-hidden className="text-[28px]">{l.attachment.vehicle ? "🛺" : "🎁"}</span>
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
