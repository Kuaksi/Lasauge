import type { ReactNode } from "react";
import { cn } from "./cn";
import { Ribbon } from "./Ribbon";

export interface PanelProps {
  children: ReactNode;
  title?: string;
  variant?: "wood" | "stone" | "parchment";
  className?: string;
  bodyClassName?: string;
  as?: "section" | "div" | "aside";
  id?: string;
}

/** 9-slice framed panel (carved wood/stone border, gold rivets). Parchment variant for content. */
export function Panel({ children, title, variant = "wood", className, bodyClassName, as: Tag = "section", id }: PanelProps) {
  const frameClass = variant === "parchment" ? "frame-parchment" : variant === "stone" ? "frame-stone" : "frame-wood";
  return (
    <Tag id={id} className={cn("relative", frameClass, title && "mt-4", className)} aria-label={title}>
      {title && (
        <div className="absolute -top-[34px] left-1/2 -translate-x-1/2 whitespace-nowrap">
          <Ribbon>{title}</Ribbon>
        </div>
      )}
      <div className={cn(title && "pt-2", bodyClassName)}>{children}</div>
    </Tag>
  );
}

/** Parchment content area for use inside a frame. */
export function Parchment({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("frame-parchment", className)}>{children}</div>;
}
