import Link from "next/link";
import { Button, Panel } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="flex min-h-[80dvh] flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="font-pixel text-[64px] text-gold-300 [text-shadow:4px_4px_0_#140d08]">404</p>
      <Panel><p>This dungeon room doesn&apos;t exist. Maybe it was patched out?</p></Panel>
      <Link href="/hub"><Button>Back to town</Button></Link>
    </main>
  );
}
