import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProfileDoll } from "./ProfileDoll";
import { ItemCard } from "@/components/game/ItemCard";
import { Panel } from "@/components/ui";
import { CLASSES } from "@/lib/character/classes";
import { publicProfile } from "@/lib/server/social";
import { formatDayShort } from "@/lib/time/day";
import { formatShare } from "@/lib/trivia/scoring";

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }): Promise<Metadata> {
  const { name } = await params;
  return { title: decodeURIComponent(name) };
}

export default async function ProfilePage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const p = await publicProfile(decodeURIComponent(name));
  if (!p) notFound();
  const def = CLASSES[p.cls];
  return (
    <main className="space-y-2 px-3 pb-10 pt-4">
      <Link href="/ranks" className="text-[13px] text-gold-300 underline">← Ranks</Link>
      <section className="overflow-hidden rounded-[10px] border-4 border-[#24304d] bg-[#24304d]">
        <div className="bg-[#2f3f66] px-3 py-2">
          <h1 className="font-pixel text-[20px] text-white">{p.name}</h1>
          <p className="text-[13px] text-[#c8d4ff]">{def.icon} Lv {p.level} {def.name}{p.activeTitle ? ` · “${p.activeTitle}”` : ""}</p>
        </div>
        <div className="flex h-[280px] items-end justify-center bg-[radial-gradient(ellipse_at_50%_85%,#ffffff_0%,#e8eefc_35%,#b9c8ef_70%,#8fa3d6_100%)]">
          <ProfileDoll appearance={p.appearance} cls={p.cls} gear={p.gear} name={p.name} />
        </div>
      </section>
      <Panel title="Legend" className="mt-10">
        <dl className="grid grid-cols-2 gap-y-1 text-[14px]">
          <dt>⭐ Power</dt><dd className="text-right font-pixel">{p.stats.power}</dd>
          <dt>🔥 Streak (best)</dt><dd className="text-right font-pixel">{p.streak} ({p.bestStreak})</dd>
          <dt>🏰 Deepest stage</dt><dd className="text-right font-pixel">{p.highestStage}/50</dd>
          <dt>📜 Daily runs</dt><dd className="text-right font-pixel">{p.runs}</dd>
          <dt>🏆 Best score</dt><dd className="text-right font-pixel">{p.bestScore ? `${p.bestScore.score} (${formatDayShort(p.bestScore.dayKey)})` : "—"}</dd>
        </dl>
        {p.rarest && (
          <p className="mt-3 text-[14px]">
            💎 Rarest answer ever: <b className="mythic-text font-pixel">{p.rarest.canonical}</b> — {formatShare(p.rarest.share)}
            <span className="block text-[12px] text-[#c9c3b6]">“{p.rarest.prompt}”</span>
          </p>
        )}
        {p.titles.length > 0 && <p className="mt-2 text-[13px]">🏅 Titles: {p.titles.join(", ")}</p>}
      </Panel>
      <Panel title="Gear" className="mt-10">
        <div className="space-y-3">{p.items.map((it) => <ItemCard key={it.id} item={it} cls={p.cls} />)}</div>
      </Panel>
    </main>
  );
}
