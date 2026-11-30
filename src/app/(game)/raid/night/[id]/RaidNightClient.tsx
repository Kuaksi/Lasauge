"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PaperDoll } from "@/components/game/PaperDoll";
import { PetSprite } from "@/components/game/PetSprite";
import { useGame } from "@/components/game/GameContext";
import { Button, Panel, cn, useToast } from "@/components/ui";
import type { Appearance } from "@/lib/character/appearance";
import { CLASSES, type ClassId } from "@/lib/character/classes";
import { ABILITIES } from "@/lib/combat/abilities";
import type { Action } from "@/lib/combat/engine";
import { LIVE } from "@/lib/live/config";
import { play } from "@/lib/client/sfx";
import type { EquippedTiers } from "@/lib/sprites/hero-manifest";

interface P { id: string; name: string; cls: ClassId; appearance: Appearance; gear: EquippedTiers; hp: number; maxHp: number; damage: number; over: boolean; acted: boolean; ghost: boolean; online: boolean; lastDamage: number }
interface NightState {
  id: string;
  status: "lobby" | "active" | "done";
  host: boolean;
  round: number;
  turnLimit: number;
  msLeft: number;
  boss: { name: string; sprite: string; fallbackSprite: string };
  raidHp: number;
  raidMaxHp: number;
  players: P[];
  me: { abilities: string[]; cooldowns: number[]; mp: number; maxMp: number; potions: number; canUse: Record<Action, boolean>; charging: string | null; picked: Action | null; over: boolean } | null;
}
const fmt = (n: number) => n.toLocaleString("en-US");

export function RaidNightClient({ sessionId }: { sessionId: string }) {
  const { hero, refresh } = useGame();
  const router = useRouter();
  const toast = useToast();
  const [s, setS] = useState<NightState | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [sprite, setSprite] = useState<string | null>(null);
  const lastRound = useRef(-1);
  const [hits, setHits] = useState<{ id: string; dmg: number; key: number }[]>([]);

  useEffect(() => {
    let alive = true;
    const poll = () =>
      fetch(`/api/raid/night/${sessionId}`, { cache: "no-store" })
        .then(async (r) => {
          const d = await r.json();
          if (!alive) return;
          if (!r.ok) return setErr(d.error ?? "Could not load the raid.");
          const st = d as NightState;
          if (st.round !== lastRound.current && lastRound.current >= 0 && st.status !== "lobby") {
            // a round resolved: float everyone's damage
            setHits(st.players.filter((p) => p.lastDamage > 0).map((p) => ({ id: p.id, dmg: p.lastDamage, key: Date.now() + Math.random() })));
            play("hit");
          }
          if (st.status === "done" && lastRound.current !== -2) void refresh();
          lastRound.current = st.status === "done" ? -2 : st.round;
          setS(st);
          setFetchedAt(Date.now());
        })
        .catch(() => {});
    void poll();
    const iv = setInterval(poll, LIVE.pollMs);
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => {
      alive = false;
      clearInterval(iv);
      clearInterval(tick);
    };
  }, [sessionId, refresh]);

  useEffect(() => {
    if (!s) return;
    const img = new Image();
    img.onload = () => setSprite(s.boss.sprite);
    img.onerror = () => setSprite(s.boss.fallbackSprite);
    img.src = `/sprites/monsters/${s.boss.sprite}.png`;
  }, [s?.boss.sprite, s?.boss.fallbackSprite, s]);

  async function post(path: string, body?: unknown) {
    const r = await fetch(`/api/raid/night/${sessionId}/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const d = await r.json();
    if (!r.ok) toast(d.error ?? "Something went wrong.", "error");
    return r.ok ? d : null;
  }
  async function act(a: Action) {
    if (!s?.me || s.me.picked || s.me.over) return;
    play("click");
    const d = await post("act", { action: a });
    if (d) setS(d as NightState);
  }

  if (err) return <p className="p-6 text-center">{err} <Link href="/raid" className="underline">Back to the raid</Link></p>;
  if (!s) return <p className="p-6 text-center font-pixel">Gathering the party…</p>;
  const left = Math.max(0, s.msLeft - (now - fetchedAt));
  const total = s.players.reduce((a, p) => a + p.damage, 0);

  return (
    <div className="space-y-3 px-3 pb-8 pt-3 lg:px-0">
      <p><Link href="/raid" className="font-pixel text-[13px] text-[#8fd3ff] underline">← Raid</Link></p>
      <section aria-label="Raid night" className="relative overflow-hidden rounded-[10px] border-4 border-[#3a1f2a] bg-[radial-gradient(ellipse_at_70%_70%,#5a2a3a_0%,#2a1622_55%,#140a12_100%)] p-3">
        <div className="flex items-center justify-between font-pixel text-[12px] text-[#ffd0c8]">
          <span>🔥 LIVE RAID NIGHT · {s.boss.name}</span>
          {s.status === "active" && <span>Round {Math.min(s.round + 1, s.turnLimit)}/{s.turnLimit} · ⏳ {Math.ceil(left / 1000)}s</span>}
        </div>
        <div className="relative mt-2 flex min-h-[200px] items-end justify-between gap-2">
          <ul className="flex flex-1 flex-wrap items-end gap-x-1 gap-y-2">
            {s.players.map((p) => (
              <li key={p.id} className={cn("relative flex w-[76px] flex-col items-center", p.over && s.status === "active" && "opacity-50")}>
                {hits.filter((h) => h.id === p.id).map((h) => (
                  <span key={h.key} className="pop-in pointer-events-none absolute -top-2 z-10 font-pixel text-[13px] text-[#ffe066] [text-shadow:1px_1px_0_#000]">⚔ {fmt(h.dmg)}</span>
                ))}
                <div className="h-[72px] w-[64px] overflow-hidden"><div className="-ml-[32px] -mt-[56px]"><PaperDoll appearance={p.appearance} cls={p.cls} gear={p.gear} scale={2} animate={false} label={p.name} /></div></div>
                <p className="w-full truncate text-center font-pixel text-[10px] text-white">
                  {p.online && <span className="mr-0.5 inline-block h-2 w-2 rounded-full bg-[#3fd35c]" aria-label="online" />}
                  {p.name}
                </p>
                {s.status !== "lobby" && (
                  <>
                    <div className="h-1.5 w-full border border-black bg-[#2a1018]"><div className="h-full bg-[#e0403f]" style={{ width: `${(p.hp / p.maxHp) * 100}%` }} /></div>
                    <p className="font-pixel text-[9px] text-[#ffd0c8]">{p.ghost ? "👻 ghost" : p.over ? "done" : p.acted ? "✓ ready" : "choosing…"}</p>
                  </>
                )}
              </li>
            ))}
          </ul>
          {sprite && <div className={cn(s.status === "active" && "bob")}><PetSprite sprite={sprite} size={150} label={s.boss.name} /></div>}
        </div>
        <div className="mt-2 h-3 border-2 border-black bg-[#2a1018]" role="progressbar" aria-label="Raid boss shared health" aria-valuenow={s.raidHp} aria-valuemax={s.raidMaxHp}>
          <div className="h-full bg-gradient-to-r from-[#ff4d5e] to-[#ffb13d]" style={{ width: `${(s.raidHp / Math.max(1, s.raidMaxHp)) * 100}%` }} />
        </div>
        <p className="mt-1 text-center font-pixel text-[11px] text-white">{fmt(s.raidHp)} HP left this week · party damage {fmt(total)}</p>
      </section>

      {s.status === "lobby" && (
        <Panel className="text-center">
          <p className="font-pixel text-[15px]">{s.players.length}/{LIVE.raidMaxPlayers} heroes ready</p>
          <p className="text-[12px] text-[#c9c3b6]">Share the word in the group chat — friends can join from the Raid tab.</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {s.host ? <Button variant="green" onClick={() => post("start")}>Start the fight!</Button> : <p className="self-center font-pixel text-[13px]">Waiting for the host… <span className="animate-pulse">●</span></p>}
            <Button variant="dark" onClick={async () => { await post("leave"); router.push("/raid"); }}>Leave</Button>
          </div>
        </Panel>
      )}

      {s.status === "active" && s.me && (
        <div className="rounded-[8px] border-[3px] border-[#1d2224] bg-gradient-to-b from-[#3d484c] to-[#323b3e] p-2">
          <p className={cn("mb-1.5 text-center font-pixel text-[13px]", s.me.charging ? "animate-pulse text-[#ff8f8f]" : "text-gold-300")}>
            {s.me.over ? "Your fight is over — cheering the others on!" : s.me.picked ? "✓ Move locked in — waiting for the party" : s.me.charging ? "⚠ The boss is charging! Defend or counter!" : "Pick your move"}
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {[0, 1, 2, 3].map((i) => {
              const ab = ABILITIES[s.me!.abilities[i]];
              if (!ab) return <div key={i} className="rounded border-2 border-dashed border-[#1d2224]" />;
              const a = `s${i}` as Action;
              const ok = !s.me!.picked && !s.me!.over && s.me!.canUse[a];
              return (
                <button key={i} type="button" disabled={!ok} onClick={() => act(a)} aria-label={`${ab.name}, ${ab.mana} MP`} className={cn("btn-pixel relative flex flex-col items-center px-0.5 py-1.5 text-[10px] leading-tight", ok ? "bg-gradient-to-b from-[#5a7bd6] to-[#2a3f8f] text-white" : "bg-[#3a3448] text-[#aaa]")}>
                  <span aria-hidden className="text-[20px]">{ab.icon}</span>
                  <span className="font-pixel">{ab.name}</span>
                  {s.me!.cooldowns[i] > 0 && <span className="absolute inset-0 flex items-center justify-center rounded bg-black/60 font-pixel text-[16px]">{s.me!.cooldowns[i]}T</span>}
                </button>
              );
            })}
          </div>
          <div className="mt-1.5 grid grid-cols-[2fr_1fr_1fr] gap-1.5">
            <Button size="md" disabled={!!s.me.picked || s.me.over} onClick={() => act("attack")} icon="⚔">Attack</Button>
            <Button size="sm" variant={s.me.charging ? "red" : "dark"} disabled={!!s.me.picked || s.me.over} onClick={() => act("defend")} icon="🛡">Defend</Button>
            <Button size="sm" variant="dark" disabled={!!s.me.picked || s.me.over || !s.me.canUse.potion} onClick={() => act("potion")} icon="🧪">×{s.me.potions}</Button>
          </div>
          <p className="mt-1 text-center text-[10px] text-[#b9c5c9]">MP {s.me.mp}/{s.me.maxMp} · {CLASSES[hero.cls].icon} {hero.name}</p>
        </div>
      )}

      {s.status === "done" && (
        <Panel className="text-center">
          <p className="pop-in font-pixel text-[26px] text-gold-300">RAID NIGHT OVER</p>
          <p className="font-pixel text-[16px]">Together you dealt {fmt(total)} damage!</p>
          <ol className="mt-2 space-y-0.5 text-left text-[13px]">
            {[...s.players].sort((a, b) => b.damage - a.damage).map((p, i) => (
              <li key={p.id} className="flex justify-between border-b border-[#3a3448]"><span>{i + 1}. {CLASSES[p.cls].icon} {p.name}{p.ghost ? " 👻" : ""}</span><b className="font-pixel">{fmt(p.damage)}</b></li>
            ))}
          </ol>
          <Button className="mt-3" block onClick={() => router.push("/raid")}>Back to the raid</Button>
        </Panel>
      )}
    </div>
  );
}
