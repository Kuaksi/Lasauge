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
      <p className="font-pixel text-[15px] text-[#dde5e8]">School trivia · Rare answers · One giant raid boss</p>
      <Panel className="w-full text-left">
        <ol className="space-y-2 text-[15px] leading-snug">
          <li>📜 Every day at midnight Eastern: <b>7 school questions</b>, from 1st grade up to 10th grade, each with many right answers. Keep guessing until you hit one!</li>
          <li>💎 <b>The rarer your answer, the more points</b>, and the harder you hit the raid boss everyone is fighting together.</li>
          <li>⚔ Pick your look: 8 races, 5 classes, each with its own special hit, plus sets, Mythic cosmetics and pets.</li>
          <li>🧠 Challenge friends to trivia duels, live or on your own time.</li>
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
        <Link href="/login"><Button size="lg" block>Play</Button></Link>
      </div>
    </main>
  );
}
