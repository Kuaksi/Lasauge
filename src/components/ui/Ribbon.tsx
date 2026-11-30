import type { ReactNode } from "react";
import { cn } from "./cn";

export function Ribbon({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h2
      className={cn(
        "ribbon font-pixel font-bold text-[16px] leading-none text-white py-[9px] [text-shadow:0_2px_0_rgba(0,0,0,0.25)]",
        className,
      )}
    >
      {children}
    </h2>
  );
}
