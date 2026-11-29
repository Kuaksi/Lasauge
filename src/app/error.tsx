"use client";
import { Button, Panel } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-[80dvh] flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="font-pixel text-[40px] text-[#ff6b6b] [text-shadow:4px_4px_0_#140d08]">CRITICAL HIT</p>
      <Panel><p>Something went wrong on our side. Your hero and loot are safe.</p></Panel>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
