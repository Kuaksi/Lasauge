import type { ReactNode } from "react";
import { BottomNav } from "@/components/game/BottomNav";
import { GameProvider } from "@/components/game/GameContext";
import { Hud } from "@/components/game/Hud";
import { MotionPref } from "@/components/game/MotionPref";
import { LivePresence } from "@/components/game/LivePresence";
import { MusicDirector } from "@/components/game/MusicDirector";
import { RaidReminder } from "@/components/game/RaidReminder";
import { requireCharacter } from "@/lib/auth/session";
import { heroSummary } from "@/lib/server/character";

export default async function GameLayout({ children }: { children: ReactNode }) {
  const { character } = await requireCharacter();
  const summary = await heroSummary(character);
  return (
    <GameProvider initial={summary}>
      <MotionPref />
      <LivePresence />
      <MusicDirector />
      <RaidReminder />
      {/* Phone: HUD on top, tab bar at the bottom. PC (lg): menu sidebar on the left, wide content. */}
      <div className="game-shell flex min-h-[100dvh] flex-col sm:min-h-full lg:flex-row">
        <div className="flex min-w-0 flex-1 flex-col">
          <Hud />
          <div className="flex-1 pb-24 sm:pb-4 lg:mx-auto lg:w-full lg:max-w-[1180px] lg:px-6 lg:pb-10 lg:pt-4">{children}</div>
        </div>
        <BottomNav />
      </div>
    </GameProvider>
  );
}
