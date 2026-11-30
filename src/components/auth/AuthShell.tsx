import Link from "next/link";
import type { ReactNode } from "react";
import { Panel } from "@/components/ui";

export function AuthShell({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 px-4 py-10 sm:min-h-full">
      <Link href="/" className="font-pixel text-4xl text-gold-300 [text-shadow:3px_3px_0_#1d2224] focus-pixel">
        LASAUGE
      </Link>
      <Panel title={title} className="w-full">
        {children}
      </Panel>
      {footer && <div className="text-center text-[14px] text-[#d8cdb4]">{footer}</div>}
    </main>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="block space-y-1">
        <span className="font-pixel text-[13px] text-gold-300">{label}</span>
        {children}
      </label>
      {hint && <p className="text-[12px] text-[#c9c3b6]">{hint}</p>}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="border-2 border-[#1d2224] bg-[#8f2a2a] px-3 py-2 text-[14px] text-white">
      {message}
    </p>
  );
}

export function FormNotice({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="status" className="border-2 border-[#1d2224] bg-[#2f7a3a] px-3 py-2 text-[14px] text-white">
      {message}
    </p>
  );
}
