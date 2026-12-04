"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PetSprite } from "@/components/game/PetSprite";
import { ItemIcon } from "@/components/game/ItemIcon";
import { HpBar, IdleBoss } from "@/components/game/RaidStrikeScene";
import { useGame } from "@/components/game/GameContext";
import { Panel, cn } from "@/components/ui";
import { CLASSES } from "@/lib/character/classes";
import { TIER_BY_ID, type Tier } from "@/lib/game/config";
import { play } from "@/lib/client/sfx";
import type { RaidState } from "@/lib/server/raid";

const fmt = (n: number) => n.toLocaleString("en-US");
const TIERS: Tier[] = ["common", "uncommon", "rare", "epic", "legendary", "mythic"];

function Reward({ reward, size = 48 }: { reward: RaidState["reward"]; size?: number }) {
  const { hero } = useGame();
  if (reward.kind === "pet" && reward.sprite) return <PetSprite sprite={reward.sprite} size={size} grade="mythic" label={reward.name} />;
  if (reward.kind === "cosmetic" && reward.slot) return <ItemIcon slot={reward.slot} tier="lasauge" cls={hero.cls} size={size + 8} uniqueId={reward.id} label={reward.name} />;
  return null;
}

/** The raid: one boss for everyone, until it dies. Daily quest answers are the only way to hit it. */
export function RaidClient() {
  const { hero, refresh } = useGame();
  const [raid, setRaid] = useState<RaidState | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/raid", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => alive && d && setRaid(d as RaidState));
    void load();
    const iv = setInterval(load, 20_000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, []);
  const celebrating = !!raid?.celebrate;
  useEffect(() => {
    if (celebrating) play("levelUp");
  }, [celebrating]);

  async function dismissCelebration() {
    if (!raid?.celebrate) return;
    await fetch("/api/raid/celebrate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ raidId: raid.celebrate.raidId }) });
    setRaid({ ...raid, celebrate: null });
    void refresh();
  }

  if (!raid) return <p className="p-6 text-center font-pixel text-gold-300">Summoning the raid boss…</p>;
  const damaged = 1 - raid.hp / Math.max(1, raid.maxHp);

  return (
    <div className="space-y-4 px-3 pb-8 pt-3 lg:px-0">
      <section aria-label="Raid boss" className="relative overflow-hidden rounded-[10px] border-4 border-[#3a1f2a] bg-[radial-gradient(ellipse_at_50%_80%,#5a2a3a_0%,#2a1622_55%,#140a12_100%)] p-3 shadow-[0_4px_0_#1a0c12]">
        <p className="font-pixel text-[11px] tracking-[0.2em] text-[#ffb3a8]">RAID BOSS #{raid.number} · STAYS UNTIL IT DIES</p>
        <h1 className="font-pixel text-[22px] text-white [text-shadow:2px_2px_0_#000]">{raid.boss.name}</h1>
        <div className="relative mx-auto my-2 flex h-[200px] items-end justify-center">
          <div aria-hidden className="absolute bottom-2 h-5 w-48 rounded-[50%] bg-black/40" />
          <div className="relative" style={{ filter: `saturate(${1 - damaged * 0.5}) brightness(${1 - damaged * 0.25})` }}>
            <IdleBoss sprite={raid.boss.sprite} size={192} label={raid.boss.name} />
            {damaged > 0.25 && <span aria-hidden className="absolute left-[30%] top-[35%] text-[22px] opacity-80">💢</span>}
            {damaged > 0.5 && <span aria-hidden className="absolute right-[25%] top-[55%] text-[22px] opacity-80">💥</span>}
            {damaged > 0.75 && <span aria-hidden className="absolute left-[45%] top-[15%] animate-pulse text-[26px]">🔥</span>}
          </div>
        </div>
        <HpBar hp={raid.hp} maxHp={raid.maxHp} className="h-6" />
        <p className="mt-2 text-center text-[13px] text-[#ffd0c8]">{raid.boss.intro}</p>
        <div className="mt-3 flex items-center gap-3 rounded border-[3px] border-black bg-black/30 p-2">
          <span className="shrink-0"><Reward reward={raid.reward} /></span>
          <p className="text-[13px] text-[#f4ecd8]">
            <span className="font-pixel text-[#ffe066]">Drops: {raid.reward.name}</span>
            {raid.reward.kind === "pet" ? " as a Mythic pet" : ""} for <b>everyone</b> who hits it.
          </p>
        </div>
        <Link href="/quest" className="btn-pixel mt-3 block bg-gold-400 py-2.5 text-center font-pixel text-[15px] text-ink">
          {hero.quest.finished ? "✔ You hit it today. Come back tomorrow!" : "⚔ Hit it: answer today's quest"}
        </Link>
        <p className="mt-2 text-center text-[12px] text-[#c9c3b6]">
          {raid.me.damage ? <>You&apos;ve dealt <b className="text-white">{fmt(raid.me.damage)}</b> damage (#{raid.me.rank} of {raid.hitters}).</> : `${raid.hitters} heroes have hit it so far.`}
        </p>
      </section>

      <Panel title="Damage per right answer" className="mt-8">
        <p className="text-[13px] text-[#c9c3b6]">No stats, no gear: only how rare your answer is.</p>
        <ul className="mt-2 grid grid-cols-3 gap-1 text-center text-[12px] sm:grid-cols-6">
          {TIERS.map((t) => (
            <li key={t} className="rounded border-2 border-[#1d2224] bg-black/20 px-1 py-1">
              <span className="block font-pixel" style={{ color: TIER_BY_ID[t].color }}>{TIER_BY_ID[t].label}</span>
              <span className="font-pixel text-white">{fmt(raid.damage[t])}</span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Top damage" className="mt-8">
        {raid.board.length === 0 ? (
          <p className="text-[13px] text-[#c9c3b6]">Nobody has hit it yet. Be the first!</p>
        ) : (
          <ol className="space-y-1">
            {raid.board.map((p, i) => (
              <li key={p.name} className={cn("flex items-center gap-2 rounded px-1.5 py-1", p.me ? "bg-[#2f6b3a]/60" : "bg-black/15")}>
                <span className="w-6 text-right font-pixel text-[12px] text-[#c9c3b6]">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-[14px]">{CLASSES[p.cls].icon} {p.name}</span>
                <span className="font-pixel text-[13px] text-[#ffb3a8]">{fmt(p.damage)}</span>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <Panel title="Up next" className="mt-8">
        <div className="flex items-center gap-3">
          <IdleBoss sprite={raid.next.sprite} size={64} label={raid.next.name} className="shrink-0 opacity-80" />
          <p className="text-[13px]">
            When {raid.boss.name} falls, <b>{raid.next.name}</b> arrives. It drops <b>{raid.next.reward.name}</b>.
          </p>
        </div>
      </Panel>

      {raid.log.length > 0 && (
        <Panel title="Raid log" className="mt-8">
          <ul className="space-y-1 text-[13px]">
            {raid.log.map((l, i) => (
              <li key={i} className="border-b border-black/20 pb-1">{l.text}</li>
            ))}
          </ul>
        </Panel>
      )}
      <p className="text-center"><Link href="/raid/history" className="font-pixel text-[13px] text-[#8fd3ff] underline">📜 Bosses we&apos;ve killed</Link></p>

      {raid.celebrate && (
        <button type="button" onClick={dismissCelebration} className="fixed inset-0 z-[2100] flex flex-col items-center justify-center gap-3 bg-black/85 p-6 text-center" aria-label="Raid victory — tap to continue">
          <span className="pop-in font-pixel text-[40px] text-gold-300 [text-shadow:4px_4px_0_#000]">RAID CLEARED!</span>
          <span className="font-pixel text-[18px] text-white">{raid.celebrate.boss} has fallen.</span>
          <Reward reward={raid.celebrate.reward} size={72} />
          <span className="font-pixel text-[15px] text-[#ffe066]">You got {raid.celebrate.reward.name}{raid.celebrate.reward.kind === "pet" ? " (Mythic pet)" : ""}!</span>
          <span className="text-[13px] text-[#c9c3b6]">It&apos;s in your Wardrobe. Tap to continue.</span>
        </button>
      )}
    </div>
  );
}
