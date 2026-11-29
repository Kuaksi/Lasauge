import Link from "next/link";
import { Panel } from "@/components/ui";

export const metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <main className="space-y-6 p-4 pt-12">
      <Panel title="Terms of Play">
        <div className="space-y-3 text-[15px] leading-relaxed">
          <p>Lasauge is a free game. Play fair: one account per person, no bots, scripts or answer sharing before the daily reset.</p>
          <p>We store your email, a salted argon2id hash of your password, your hero and your game history. We never sell your data. You can delete your account and all of its data at any time from Settings.</p>
          <p>Character names must not be offensive or impersonate others. We may rename or remove characters that break these rules.</p>
          <p>Questions and answers are reviewed but may contain mistakes; scoring may be corrected after the fact. Gear you have already received is never taken away.</p>
          <p>All game art, music and text are original or used under permissive licenses (see Credits). Game titles mentioned in questions belong to their owners.</p>
        </div>
      </Panel>
      <p className="text-center"><Link className="text-gold-300 underline" href="/signup">Back</Link></p>
    </main>
  );
}
