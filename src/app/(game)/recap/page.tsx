import { Panel, TierBadge } from "@/components/ui";
import { SLOT_META, tierForShare, type Slot } from "@/lib/game/config";
import { dailyRecap } from "@/lib/server/social";
import { addDays, dayKeyFor, formatDayShort } from "@/lib/time/day";
import { formatShare } from "@/lib/trivia/scoring";

export const metadata = { title: "Daily Recap" };

export default async function RecapPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const { day } = await searchParams;
  const key = day && /^\d{4}-\d{2}-\d{2}$/.test(day) && day < dayKeyFor() ? day : addDays(dayKeyFor(), -1);
  const recap = await dailyRecap(key);
  return (
    <div className="space-y-2 px-3 pb-6 pt-3">
      <h1 className="font-pixel text-[20px] text-gold-300">Recap · {formatDayShort(key)}</h1>
      {!recap ? (
        <Panel><p>No quest was played that day.</p></Panel>
      ) : (
        <>
          <p className="text-[13px] text-[#c9c3b6]">{recap.players} heroes finished. {recap.finalized ? "Final rarity." : "Rarity is still provisional."}</p>
          {recap.questions.map((q, i) => (
            <Panel key={i} title={`${SLOT_META[q.slot as Slot].emoji} Q${i + 1}`} className="mt-10">
              <p className="text-[16px] font-bold">{q.prompt}</p>
              <p className="text-[12px] text-[#c9c3b6]">{q.correct} correct answers · {q.distinct} different answers</p>
              <ul className="mt-2 space-y-1 text-[14px]">
                {q.top.map((a) => (
                  <li key={a.canonical} className="flex items-center gap-2">
                    <span className="w-12 text-right font-pixel">{formatShare(a.share)}</span>
                    <span className="h-3 bg-gold-400" style={{ width: `${Math.max(2, a.share * 160)}px` }} aria-hidden />
                    <span className="flex-1">{a.canonical}</span>
                    <TierBadge tier={tierForShare(a.share)} size="sm" />
                  </li>
                ))}
              </ul>
              {q.unique.length > 0 && <p className="mt-2 text-[13px]"><span className="mythic-text font-pixel">One of a kind:</span> {q.unique.join(", ")}</p>}
            </Panel>
          ))}
        </>
      )}
    </div>
  );
}
