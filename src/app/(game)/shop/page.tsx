import Link from "next/link";
import { Panel } from "@/components/ui";

export const metadata = { title: "Shop" };

/** The shop isn't open yet. */
export default function ShopPage() {
  return (
    <div className="space-y-4 px-3 pb-8 pt-6 lg:px-0">
      <Panel title="🛒 Shop" className="mt-8 text-center">
        <p className="pop-in font-pixel text-[28px] text-gold-300">Coming soon!</p>
        <p className="mt-2 text-[14px] text-[#c9c3b6]">The merchant is still unpacking his cart. Save up your 🪙 gold and 💠 Essence — you&apos;ll want them.</p>
        <p className="mt-4 text-[44px]" aria-hidden>🧺🪙💠</p>
        <Link href="/hub" className="mt-4 inline-block font-pixel text-[13px] text-[#8fd3ff] underline">Back to town</Link>
      </Panel>
    </div>
  );
}
