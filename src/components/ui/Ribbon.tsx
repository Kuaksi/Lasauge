import type { ReactNode } from "react";
import { cn } from "./cn";

export function Ribbon({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h2
      className={cn(
        "ribbon font-pixel font-semibold text-[16px] leading-none text-[#fff3c4] py-[9px] px-3 [text-shadow:2px_2px_0_#140d08]",
        className,
      )}
    >
      {children}
    </h2>
  );
}
