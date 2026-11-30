"use client";
import { useId, useState, type ReactNode } from "react";
import { cn } from "./cn";

/** Hover/focus/tap tooltip. */
export function Tooltip({ content, children, className }: { content: ReactNode; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span
      className={cn("relative inline-flex", className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onClick={() => setOpen((o) => !o)}
      aria-describedby={open ? id : undefined}
    >
      {children}
      {open && (
        <span
          id={id}
          role="tooltip"
          className="absolute bottom-full left-1/2 z-50 mb-2 w-max max-w-[220px] -translate-x-1/2 border-2 border-[#1d2224] bg-[#ffffff] px-2 py-1.5 text-[12px] leading-snug text-ink shadow-[3px_3px_0_#1d2224]"
        >
          {content}
        </span>
      )}
    </span>
  );
}
