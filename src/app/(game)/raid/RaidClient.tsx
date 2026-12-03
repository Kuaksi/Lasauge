"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PetSprite } from "@/components/game/PetSprite";
import { useGame } from "@/components/game/GameContext";
import { Button, Panel, cn, useToast } from "@/components/ui";
import { CLASSES, type ClassId } from "@/lib/character/classes";
import { play } from "@/lib/client/sfx";
import { BackToBattle } from "@/components/game/BackToBattle";
import { ItemIcon } from "@/components/game/ItemIcon";
import type { Slot } from "@/lib/game/config";

export type RaidWhich = "weekly" | "daily";

interface RaidState {
  id: string;
  kind: "weekly" | "event" | "daily";
  weekKey: string;
  boss: { id: string; name: string; sprite: string; fallbackSprite: string; intro: string; taunt: string; exclusive: string };
  hp: number;
  maxHp: number;
  status: "active" | "killed" | "escaped";
  deadline: string;
  killedAt: string | null;
  killer: string | null;
  mvpId: string | null;
  lastMvpId: string | null;
  phase: number;
  phases: { name: string; modifier: string }[];
  buffs: { kind: string; name: string; icon: string; caster: string; expiresAt: string }[];
  meter: { id: string; name: string; cls: ClassId; level: number; fight: number; trivia: number; support: number; total: number }[];
  log: { id: string; kind: string; text: string; at: string }[];
  fightsLeft: number;
  fightsPerDay: number;
  /** daily raid, all fights used: when the next hourly bonus fight is ready */
  nextFightAt: string | null;
  /** daily raid / event boss: the daily fights are used, now it's one bonus fight an hour */
  bonusFights: boolean;
  /** a bonus event boss (after the weekly boss died): everyone who helps gets its pet if it dies in time */
  event: { rewardPet: { name: string; sprite: string } } | null;
  /** a themed daily raid: today's cosmetic prize and the whole set */
  theme: { set: string; prize: { id: string; name: string; slot: Slot }; pieces: { id: string; name: string; slot: Slot; dayKey: string; boss: string; owned: boolean }[] } | null;
  xpPerFight: number;
  support: { name: string; icon: string; desc: string; readyAt: string | null };
  celebrate: boolean;
}

/** Weekly raid / Daily raid switch. */
function RaidTabs({ which }: { which: RaidWhich }) {
  return (
    <nav aria-label="Raids" className="grid grid-cols-2 gap-1.5">
      {(["weekly", "daily"] as const).map((w) => (
        <Link key={w} href={w === "daily" ? "/raid?raid=daily" : "/raid"} scroll={false} aria-current={which === w ? "page" : undefined} className={cn("btn-pixel py-2 text-center font-pixel text-[13px]", which === w ? "bg-gold-400 text-ink" : "bg-night-700 text-[#f4ecd8]")}>
          {w === "daily" ? "🌅 Daily raid" : "🐉 Weekly raid"}
        </Link>
      ))}
    </nav>
  );
}

const weekday = (dayKey: string) => new Date(`${dayKey}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });

const fmt = (n: number) => n.toLocaleString("en-US");
function left(iso: string, now: number) {
  const ms = Math.max(0, Date.parse(iso) - now);
  const d = Math.floor(ms / 86_400_000), h = Math.floor((ms % 86_400_000) / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function RaidClient({ which }: { which: RaidWhich }) {
  const q = which === "daily" ? "?raid=daily" : "";
  const { hero, refresh } = useGame();
  const router = useRouter();
  const toast = useToast();
  const [raid, setRaid] = useState<RaidState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [sprite, setSprite] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/raid${q}`);
    if (r.ok) setRaid((await r.json()) as RaidState);
  }, [q]);
  useEffect(() => {
    let alive = true;
    void fetch(`/api/raid${q}`).then(async (r) => r.ok && alive && setRaid((await r.json()) as RaidState));
    const iv = setInterval(() => {
      setNow(Date.now());
    }, 30_000);
    const poll = setInterval(() => void load(), 60_000);
    return () => {
      alive = false;
      clearInterval(iv);
      clearInterval(poll);
    };
  }, [load, q]);
  // use the raid art when it exists, else a stand-in monster
  useEffect(() => {
    if (!raid) return;
    const img = new Image();
    img.onload = () => setSprite(raid.boss.sprite);
    img.onerror = () => setSprite(raid.boss.fallbackSprite);
    img.src = `/sprites/monsters/${raid.boss.sprite}.png`;
  }, [raid?.boss.sprite, raid?.boss.fallbackSprite, raid]);

  async function support() {
    const r = await fetch(`/api/raid/support${q}`, { method: "POST" });
    const d = await r.json();
    if (!r.ok) return toast(d.error ?? "Could not cast.", "error");
    play("upgrade");
    toast(`${raid?.support.name} is up for everyone for 2 hours!`, "success");
    void load();
  }

  async function dismissCelebration() {
    if (!raid) return;
    await fetch("/api/raid/celebrate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ raidId: raid.id }) });
    setRaid({ ...raid, celebrate: false });
    void refresh();
  }

  if (!raid) return <div className="space-y-4 px-3 pt-3 lg:px-0"><BackToBattle /><RaidTabs which={which} /><p className="p-6 text-center font-pixel">Summoning the raid boss…</p></div>;
  const daily = raid.kind === "daily";
  const pct = raid.maxHp ? (raid.hp / raid.maxHp) * 100 : 0;
  const damaged = 1 - raid.hp / Math.max(1, raid.maxHp);
  const total = raid.meter.reduce((a, m) => a + m.total, 0) || 1;
  const supportReady = !raid.support.readyAt || Date.parse(raid.support.readyAt) <= now;

  return (
    <div className="space-y-4 px-3 pb-8 pt-3 lg:px-0">
      <BackToBattle />
      <RaidTabs which={which} />
      {/* boss stage */}
      <section aria-label="Raid boss" className="relative overflow-hidden rounded-[10px] border-4 border-[#3a1f2a] bg-[radial-gradient(ellipse_at_50%_80%,#5a2a3a_0%,#2a1622_55%,#140a12_100%)] p-3 shadow-[0_4px_0_#1a0c12]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-pixel text-[11px] tracking-[0.2em] text-[#ffb3a8]">{daily ? (raid.theme ? `🌅 DAILY RAID · ${raid.theme.set.toUpperCase()} WEEK` : "🌅 DAILY RAID") : raid.event ? "🩸 EVENT RAID" : "WEEKLY RAID"} · {raid.phases[raid.phase]?.name}</p>
            <h1 className="font-pixel text-[22px] text-white [text-shadow:2px_2px_0_#000]">{raid.boss.name}</h1>
          </div>
          <div className="text-right font-pixel text-[12px] text-[#ffe066]">
            {raid.status === "active" ? <>⏳ {left(raid.deadline, now)}<br /><span className="text-[10px] text-[#c9c3b6]">until it escapes</span></> : raid.status === "killed" ? "💀 DEFEATED" : "🏃 ESCAPED"}
          </div>
        </div>
        <div className="relative mx-auto my-2 flex h-[200px] items-end justify-center">
          <div aria-hidden className="absolute bottom-2 h-5 w-48 rounded-[50%] bg-black/40" />
          {sprite && (
            <div className={cn("relative", raid.status === "active" && "bob")} style={{ filter: raid.status === "killed" ? "grayscale(1) brightness(0.5)" : `saturate(${1 - damaged * 0.5}) brightness(${1 - damaged * 0.25})`, transform: raid.status === "killed" ? "rotate(90deg) translateX(40px)" : undefined }}>
              <PetSprite sprite={sprite} size={192} label={raid.boss.name} />
              {damaged > 0.25 && <span aria-hidden className="absolute left-[30%] top-[35%] text-[22px] opacity-80">💢</span>}
              {damaged > 0.5 && <span aria-hidden className="absolute right-[25%] top-[55%] text-[22px] opacity-80">💥</span>}
              {damaged > 0.75 && <span aria-hidden className="absolute left-[45%] top-[15%] animate-pulse text-[26px]">🔥</span>}
            </div>
          )}
        </div>
        {/* shared HP bar with phase markers */}
        <div className="relative h-6 border-[3px] border-black bg-[#2a1018]" role="progressbar" aria-label="Raid boss shared health" aria-valuenow={raid.hp} aria-valuemax={raid.maxHp}>
          <div className="h-full bg-gradient-to-r from-[#ff4d5e] via-[#ff7a3d] to-[#ffb13d] transition-[width] duration-700" style={{ width: `${pct}%` }} />
          {[25, 50, 75].map((m) => <span key={m} aria-hidden className="absolute top-0 h-full w-[3px] bg-black/70" style={{ left: `${m}%` }} />)}
          <span className="absolute inset-0 flex items-center justify-center font-pixel text-[11px] text-white [text-shadow:1px_1px_0_#000]">{fmt(raid.hp)} / {fmt(raid.maxHp)} ({pct.toFixed(1)}%)</span>
        </div>
        <p className="mt-1 text-center text-[12px] text-[#ffd0c8]">{raid.phases[raid.phase]?.modifier}</p>
        {/* active buffs */}
        {raid.buffs.length > 0 && (
          <ul className="mt-2 flex flex-wrap justify-center gap-1.5" aria-label="Active raid buffs">
            {raid.buffs.map((b, i) => (
              <li key={i} className="rounded border-2 border-black bg-[#2a3f2a] px-2 py-0.5 font-pixel text-[11px] text-[#c8ffc8]" title={`${b.name} by ${b.caster}`}>
                {b.icon} {b.name} · {b.caster} · {left(b.expiresAt, now)}
              </li>
            ))}
          </ul>
        )}
      </section>

      {raid.event && (
        <Panel className="flex items-center gap-3">
          <PetSprite sprite={raid.event.rewardPet.sprite} size={64} grade="mythic" label={`${raid.event.rewardPet.name}, the reward pet`} />
          <p className="text-[13px]">
            {raid.status === "killed" ? (
              <>🎉 Done! Everyone who fought got <b className="text-[#ff4d5e]">{raid.event.rewardPet.name}</b> as a <b>Mythic pet</b>. Bring it to boss fights: it hits bosses extra hard.</>
            ) : (
              <>Kill {raid.boss.name} before the weekly reset and <b>everyone who fought</b> gets <b className="text-[#ff4d5e]">{raid.event.rewardPet.name}</b>, a <b>Mythic pet</b> that hits bosses extra hard. {raid.fightsPerDay} fights a day for everyone, then a bonus fight every hour!</>
            )}
          </p>
        </Panel>
      )}

      {raid.theme && (
        <Panel>
          <div className="flex items-center gap-3">
            <div className="shrink-0"><ItemIcon slot={raid.theme.prize.slot} tier="lasauge" cls={hero.cls} uniqueId={raid.theme.prize.id} size={64} label={raid.theme.prize.name} /></div>
            <p className="text-[13px]">
              {raid.status === "killed" ? (
                <>🎉 Done! Everyone who fought got the <b className="text-gold-300">{raid.theme.prize.name}</b>. Wear it from the ✨ Cosmetics tab in your Bag.</>
              ) : (
                <>Today&apos;s prize: <b className="text-gold-300">{raid.theme.prize.name}</b>. Kill {raid.boss.name} before midnight and <b>everyone who fought</b> gets it. A new piece of the {raid.theme.set} set every day!</>
              )}
            </p>
          </div>
          <ul className="mt-2 grid grid-cols-7 gap-1" aria-label={`${raid.theme.set} set`}>
            {raid.theme.pieces.map((p) => (
              <li key={p.id} className={cn("flex flex-col items-center rounded border-2 p-0.5", p.id === raid.theme!.prize.id ? "border-gold-400 bg-black/30" : "border-[#1d2224] bg-black/10", !p.owned && p.id !== raid.theme!.prize.id && "opacity-60")} title={`${p.name}: ${p.boss}, ${weekday(p.dayKey)}${p.owned ? " (owned)" : ""}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/sprites/icons/unique-${p.id}.png`} alt={p.name} width={32} height={32} className="pixelated" draggable={false} />
                <span className="font-pixel text-[10px] text-[#c9c3b6]">{p.owned ? "✅" : weekday(p.dayKey)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {raid.status === "active" ? (
        <div className="grid grid-cols-2 gap-2">
          {raid.bonusFights && raid.nextFightAt && Date.parse(raid.nextFightAt) > now ? (
            <Button size="lg" disabled icon="⏳">Bonus fight in {left(raid.nextFightAt, now)}</Button>
          ) : raid.bonusFights ? (
            <Button size="lg" onClick={() => router.push(`/raid/fight${q}`)} icon="⚔">Bonus fight!</Button>
          ) : (
            <Button size="lg" disabled={raid.fightsLeft === 0} onClick={() => router.push(`/raid/fight${q}`)} icon="⚔">Fight ({raid.fightsLeft}/{raid.fightsPerDay})</Button>
          )}
          <Button size="lg" variant="green" disabled={!supportReady} onClick={support} icon={raid.support.icon}>
            {supportReady ? raid.support.name : `Ready in ${left(raid.support.readyAt!, now)}`}
          </Button>
          <p className="col-span-2 text-center text-[12px] text-[#c9c3b6]">
            ✨ Each raid fight that hits gives <b>{fmt(raid.xpPerFight)} XP</b>. · {raid.support.icon} <b>{raid.support.name}</b>: {raid.support.desc} Lasts 2 hours for everyone.{daily ? "" : " · Correct daily answers also strike the boss — rarer answers hit harder!"}
          </p>
        </div>
      ) : (
        <Panel className="text-center">
          {raid.status === "killed" ? (
            <p className="text-[14px]">💀 Killed by <b>{raid.killer}</b>! Loot went to everyone who helped. {daily ? "A new boss arrives at midnight." : "A new boss arrives Monday."}</p>
          ) : (
            <p className="text-[14px]">{raid.boss.taunt} {daily ? "No loot today — a new boss arrives at midnight." : "No loot this week — a new boss arrives Monday."}</p>
          )}
        </Panel>
      )}

      {raid.status === "active" && !daily && <RaidNightPanel fightsLeft={raid.fightsLeft} />}

      <div className="lg:grid lg:grid-cols-2 lg:gap-4">
        <Panel title="Damage Meter" className="mt-8">
          {raid.meter.length === 0 ? (
            <p className="text-center text-[13px] text-[#c9c3b6]">Nobody has hit it yet. Be first!</p>
          ) : (
            <ol className="space-y-1.5">
              {raid.meter.map((m, i) => (
                <li key={m.id} className={cn("rounded border-2 border-[#1d2224] bg-[#262e31] p-1.5", m.id === hero.id && "border-gold-400")}>
                  <div className="flex items-center justify-between font-pixel text-[13px]">
                    <span>
                      {i + 1}. {CLASSES[m.cls].icon} {m.name}
                      {m.id === raid.lastMvpId && <span title="Last week's MVP"> 👑</span>}
                      {m.id === raid.mvpId && <span title="MVP"> 🏆</span>}
                    </span>
                    <span>{fmt(m.total)} <span className="text-[10px] text-[#9aa3b5]">{((m.total / total) * 100).toFixed(1)}%</span></span>
                  </div>
                  <div className="mt-1 flex h-2 overflow-hidden rounded-sm bg-[#1a1626]" aria-hidden>
                    <span className="bg-[#ff7a3d]" style={{ width: `${(m.fight / total) * 100}%` }} />
                    <span className="bg-[#b45cff]" style={{ width: `${(m.trivia / total) * 100}%` }} />
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#9aa3b5]">⚔ fights {fmt(m.fight)} · ✨ trivia {fmt(m.trivia)} · {m.support} support casts</p>
                </li>
              ))}
            </ol>
          )}
        </Panel>
        <Panel title="Raid Log" className="mt-8">
          <ul className="max-h-[360px] space-y-1 overflow-y-auto text-[13px]" aria-live="polite">
            {raid.log.map((l) => (
              <li key={l.id} className={cn("border-b border-[#3a3448] pb-1", l.kind === "rarity" && "font-pixel text-[#ff8fa0]", l.kind === "kill" && "font-pixel text-gold-300", l.kind === "phase" && "text-[#ffb3a8]")}>
                <span className="mr-1 text-[10px] text-[#6f6a78]">{new Date(l.at).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })}</span>
                {l.text}
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <p className="text-center"><Link href="/raid/history" className="font-pixel text-[13px] text-[#8fd3ff] underline">Past raids →</Link></p>

      {raid.celebrate && (
        <button type="button" onClick={dismissCelebration} className="fixed inset-0 z-[150] flex flex-col items-center justify-center gap-3 bg-black/80 p-6 text-center" aria-label="Raid victory — tap to continue">
          <span className="pop-in font-pixel text-[44px] text-gold-300 [text-shadow:4px_4px_0_#000]">RAID CLEARED!</span>
          <span className="font-pixel text-[18px] text-white">{raid.boss.name} has fallen.</span>
          <span className="font-pixel text-[16px] text-[#ffe066]">💀 Kill Shot: {raid.killer}</span>
          <span className="text-[13px] text-[#c9c3b6]">Check your bag for raid loot. Tap to continue.</span>
        </button>
      )}
    </div>
  );
}

interface Lobby { id: string; status: string; host: string; players: string[]; joined: boolean; full: boolean }

/** Live Raid Night: up to 8 heroes fight the boss together in synchronized rounds (+25% damage). */
function RaidNightPanel({ fightsLeft }: { fightsLeft: number }) {
  const router = useRouter();
  const toast = useToast();
  const [lobbies, setLobbies] = useState<Lobby[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () => fetch("/api/raid/night").then(async (r) => r.ok && alive && setLobbies((await r.json()) as Lobby[]));
    void load();
    const iv = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, []);
  async function create() {
    const r = await fetch("/api/raid/night", { method: "POST" });
    const d = await r.json();
    if (!r.ok) return toast(d.error ?? "Could not open a lobby.", "error");
    router.push(`/raid/night/${d.id}`);
  }
  async function join(id: string) {
    const r = await fetch(`/api/raid/night/${id}/join`, { method: "POST" });
    const d = await r.json();
    if (!r.ok) return toast(d.error ?? "Could not join.", "error");
    router.push(`/raid/night/${id}`);
  }
  return (
    <Panel title="🔥 Live Raid Night" className="mt-8">
      <p className="mb-2 text-[13px] text-[#c9c3b6]">Fight the boss together, up to 8 heroes at once. Everyone picks a move each round; anyone who takes longer than 30 s is played by their ghost. Uses one of your raid fights · <b className="text-[#ffe066]">+25% damage</b>.</p>
      <ul className="space-y-1.5">
        {lobbies.map((l) => (
          <li key={l.id} className="flex items-center gap-2 rounded border-2 border-[#1d2224] bg-[#262e31] p-1.5 text-[13px]">
            <span className="min-w-0 flex-1">
              <b className="font-pixel">{l.host}&apos;s raid</b> · {l.players.length}/8 · {l.status === "active" ? "fighting!" : "in lobby"}
              <span className="block truncate text-[11px] text-[#9aa3b5]">{l.players.join(", ")}</span>
            </span>
            {l.joined ? (
              <Button size="sm" onClick={() => router.push(`/raid/night/${l.id}`)}>Open</Button>
            ) : (
              <Button size="sm" variant="green" disabled={l.status !== "lobby" || l.full || fightsLeft === 0} onClick={() => join(l.id)}>Join</Button>
            )}
          </li>
        ))}
      </ul>
      <Button className="mt-2" block variant="gold" disabled={fightsLeft === 0} onClick={create}>Open a lobby</Button>
    </Panel>
  );
}
