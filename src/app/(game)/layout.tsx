import type { ReactNode } from "react";
import { BottomNav } from "@/components/game/BottomNav";
import { GameProvider } from "@/components/game/GameContext";
import { Hud } from "@/components/game/Hud";
import { MotionPref } from "@/components/game/MotionPref";
import { requireCharacter } from "@/lib/auth/session";
import { heroSummary } from "@/lib/server/character";

export default async function GameLayout({ children }: { children: ReactNode }) {
  const { character } = await requireCharacter();
  const summary = await heroSummary(character);
  return (
    <GameProvider initial={summary}>
      <MotionPref />
      <div className="flex min-h-[100dvh] flex-col sm:min-h-full">
        <Hud />
        <div className="flex-1 pb-24">{children}</div>
        <BottomNav />
      </div>
    </GameProvider>
  );
}
