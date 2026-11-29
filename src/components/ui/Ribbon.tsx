import type { ReactNode } from "react";
import { cn } from "./cn";

export function Ribbon({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h2
      className={cn(
        "ribbon font-pixel text-[15px] leading-none text-gold-300 py-[10px] px-2 [text-shadow:2px_2px_0_#140d08]",
        className,
      )}
    >
      {children}
    </h2>
  );
}
