"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui";
import type { Slot } from "@/lib/game/config";
import { ItemIcon } from "./ItemIcon";
import { PetSprite } from "./PetSprite";
import { useGame } from "./GameContext";

interface Card {
  which: "daily" | "weekly";
  kind: "daily" | "weekly" | "event";
  boss: { name: string; sprite: string; fallbackSprite: string };
  hp: number;
  maxHp: number;
  fightsLeft: number;
  fightsPerDay: number;
  bonusFights: boolean;
  deadline: string;
  prize: { id: string; name: string; slot: Slot } | null;
  rewardPet: { name: string; sprite: string } | null;
}
interface Reminder { dayKey: string; daily: Card | null; weekly: Card | null }

const KEY = "lasauge:raid-popup";
/** pages where the pop-up would be in the way (you're already raiding or fighting) */
const QUIET = ["/raid", "/battle", "/fight", "/arena"];

/** Once a day: "the raid bosses are waiting!" — today's daily boss and the weekly boss, with your fights left. */
export function RaidReminder() {
  const path = usePathname();
  const { hero } = useGame();
  const [data, setData] = useState<Reminder | null>(null);
  const [open, setOpen] = useState(false);
  const quiet = QUIET.some((q) => path === q || path.startsWith(q + "/"));

  useEffect(() => {
    if (quiet || data) return;
    let alive = true;
    // a moment after the page settles, so it doesn't fight the page's own pop-ups
    const t = setTimeout(async () => {
      const r = await fetch("/api/raid/reminder").catch(() => null);
      if (!r?.ok || !alive) return;
      const d = (await r.json()) as Reminder;
      let seen: string | null = null;
      try {
        seen = localStorage.getItem(KEY);
      } catch {}
      const cards = [d.daily, d.weekly].filter((c): c is Card => !!c && c.fightsLeft > 0);
      if (!alive || !d.dayKey || seen === d.dayKey || !cards.length) return;
      setData(d);
      setOpen(true);
    }, 1500);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [quiet, data]);

  function close() {
    setOpen(false);
    try {
      if (data) localStorage.setItem(KEY, data.dayKey);
    } catch {}
  }

  if (!data) return null;
  const cards = [data.daily, data.weekly].filter((c): c is Card => !!c && c.fightsLeft > 0);
  return (
    <Modal open={open && !quiet} onClose={close} title="Raid bosses are waiting!">
      <div className="space-y-3 px-3 pb-3">
        <p className="text-center text-[13px] text-[#c9c3b6]">Team up with everyone: one HP bar for the whole server. Each fight that hits gives XP.</p>
        {cards.map((c) => {
          const pct = c.maxHp ? Math.round((c.hp / c.maxHp) * 100) : 0;
          const href = c.which === "daily" ? "/raid?raid=daily" : "/raid";
          return (
            <div key={c.which} className="rounded-[8px] border-[3px] border-[#1d2224] bg-[#262e31] p-2">
              <p className="font-pixel text-[11px] tracking-[0.15em] text-[#ffb3a8]">{c.which === "daily" ? "🌅 DAILY RAID" : c.kind === "event" ? "🩸 EVENT RAID" : "🐉 WEEKLY RAID"}</p>
              <div className="mt-1 flex items-center gap-2">
                <div className="shrink-0">
                  <PetSprite sprite={c.boss.sprite} size={64} label={c.boss.name} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-pixel text-[16px] text-white">{c.boss.name}</p>
                  <div className="mt-1 h-3 border-2 border-black bg-[#2a1018]" aria-label={`${pct}% HP left`}>
                    <div className="h-full bg-gradient-to-r from-[#ff4d5e] to-[#ffb13d]" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-1 text-[12px] text-[#c9c3b6]">{c.bonusFights ? "⚔ Bonus fight ready!" : `⚔ ${c.fightsLeft}/${c.fightsPerDay} fights left today`}</p>
                </div>
              </div>
              {c.prize && (
                <div className="mt-1.5 flex items-center gap-2 text-[12px]">
                  <div className="shrink-0"><ItemIcon slot={c.prize.slot} tier="lasauge" cls={hero.cls} uniqueId={c.prize.id} size={36} label={c.prize.name} /></div>
                  <span>Prize for everyone who fights: <b className="text-gold-300">{c.prize.name}</b></span>
                </div>
              )}
              {c.rewardPet && (
                <div className="mt-1.5 flex items-center gap-2 text-[12px]">
                  <div className="shrink-0"><PetSprite sprite={c.rewardPet.sprite} size={36} grade="mythic" label={c.rewardPet.name} /></div>
                  <span>Kill it and everyone who fought gets <b className="text-[#ff4d5e]">{c.rewardPet.name}</b>, a Mythic pet</span>
                </div>
              )}
              <Link href={href} onClick={close} className="btn-pixel mt-2 block bg-gold-400 py-2 text-center font-pixel text-[15px] text-ink">⚔ Fight {c.boss.name}</Link>
            </div>
          );
        })}
        <button type="button" onClick={close} className="block w-full text-center font-pixel text-[12px] text-[#8fd3ff] underline">Later</button>
      </div>
    </Modal>
  );
}
