import { Logo } from "@/components/ui/Logo";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button, Panel } from "@/components/ui";
import { getSession } from "@/lib/auth/session";
import { TIER_DEFS } from "@/lib/game/config";

export default async function Landing() {
  if (await getSession()) redirect("/hub");
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 px-5 py-10 text-center sm:min-h-full">
      <h1 className="flex justify-center"><Logo scale={2} /></h1>
      <p className="font-pixel text-[15px] text-[#dde5e8]">Daily trivia · Rare answers · Epic loot</p>
      <Panel className="w-full text-left">
        <ol className="space-y-2 text-[15px] leading-snug">
          <li>📜 Every day at midnight Eastern: <b>7 questions</b> with many right answers, the same for everyone. Keep guessing until you hit one!</li>
          <li>💎 <b>The rarer your answer, the more points</b>, and the better the loot.</li>
          <li>⚔ Build your hero: 8 races, 5 classes, gear sets, Mythic one-of-a-kinds… and the legendary LASAUGE! drops.</li>
          <li>🐉 Gear up your hero and take on 50 boss fights across 5 zones.</li>
        </ol>
        <div className="mt-3 flex flex-wrap gap-1">
          {TIER_DEFS.filter((t) => t.id !== "lasauge").reverse().map((t) => (
            <span key={t.id} className="border-2 border-[#1d2224] px-1.5 py-0.5 font-pixel text-[11px]" style={{ background: t.color, color: "#1d2224" }}>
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
