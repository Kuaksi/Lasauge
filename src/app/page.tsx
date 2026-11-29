import Link from "next/link";
import { redirect } from "next/navigation";
import { Button, Panel } from "@/components/ui";
import { getSession } from "@/lib/auth/session";
import { TIER_DEFS } from "@/lib/game/config";

export default async function Landing() {
  if (await getSession()) redirect("/hub");
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 px-5 py-10 text-center sm:min-h-full">
      <h1 className="font-pixel text-5xl text-gold-300 [text-shadow:4px_4px_0_#140d08]">LASAUGE</h1>
      <p className="font-pixel text-[15px] text-[#e7d3a6]">Daily gamer trivia · Rare answers · Epic loot</p>
      <Panel className="w-full text-left">
        <ol className="space-y-2 text-[15px] leading-snug">
          <li>📜 Every day at midnight Eastern: <b>5 open-ended gamer questions</b>, the same for everyone.</li>
          <li>💎 Any correct answer scores — but <b>the rarer your answer, the more points</b>.</li>
          <li>⚔ Each answer drops gear for a slot. Rarer answer, better loot.</li>
          <li>🐉 Gear up your hero and take on 50 boss fights across 5 zones.</li>
        </ol>
        <div className="mt-3 flex flex-wrap gap-1">
          {TIER_DEFS.slice().reverse().map((t) => (
            <span key={t.id} className="border-2 border-[#140d08] px-1.5 py-0.5 font-pixel text-[11px]" style={{ background: t.color, color: "#140d08" }}>
              {t.glyph} {t.label} {t.points}
            </span>
          ))}
        </div>
      </Panel>
      <div className="flex w-full flex-col gap-3">
        <Link href="/signup"><Button size="lg" block>Start Your Legend</Button></Link>
        <Link href="/login"><Button variant="dark" block>Log In</Button></Link>
      </div>
    </main>
  );
}
