import Link from "next/link";
import { Button, Panel } from "@/components/ui";

export default function Home() {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="font-pixel text-4xl text-gold-300 [text-shadow:3px_3px_0_#140d08]">LASAUGE</h1>
      <Panel className="w-full">
        <p>Five daily gamer trivia quests. The rarer your correct answer, the better your loot.</p>
      </Panel>
      <Link href="/dev/ui"><Button>UI Kit</Button></Link>
    </main>
  );
}
