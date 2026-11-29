import Link from "next/link";
import { Panel } from "@/components/ui";

export const metadata = { title: "Credits" };

export default function CreditsPage() {
  return (
    <main className="space-y-4 p-4 pt-12">
      <Panel title="Credits">
        <div className="space-y-2 text-[15px] leading-relaxed">
          <p><b>Lasauge</b> — a daily gamer trivia RPG.</p>
          <p>All pixel art (heroes, gear, monsters, bosses, scenes, UI frames, icons) was created for this game, drawn in code. Sound effects and music are synthesized in the browser.</p>
          <p>Fonts: <b>Pixelify Sans</b> and <b>Atkinson Hyperlegible</b> (Braille Institute), both under the SIL Open Font License 1.1.</p>
          <p>Gear names come from the Lasauge design sheet.</p>
          <p>Game titles, characters and studios mentioned in trivia questions belong to their respective owners; Lasauge is not affiliated with them.</p>
        </div>
      </Panel>
      <p className="text-center"><Link className="text-gold-300 underline" href="/">Back</Link></p>
    </main>
  );
}
