import Link from "next/link";
import { cn } from "@/components/ui";

/** "← Battle" link back to the Battle menu (Boss Battle / Duel / Raid). */
export function BackToBattle({ className }: { className?: string }) {
  return (
    <Link href="/fight" className={cn("inline-block font-pixel text-[13px] text-[#8fd3ff] underline focus-pixel", className)}>
      ← Battle
    </Link>
  );
}
