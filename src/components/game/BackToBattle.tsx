import Link from "next/link";
import { cn } from "@/components/ui";

/** "← Town" link back to the town square. */
export function BackToBattle({ className }: { className?: string }) {
  return (
    <Link href="/hub" className={cn("inline-block font-pixel text-[13px] text-[#8fd3ff] underline focus-pixel", className)}>
      ← Town
    </Link>
  );
}
