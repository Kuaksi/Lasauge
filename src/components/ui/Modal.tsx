"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { Ribbon } from "./Ribbon";
import { cn } from "./cn";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
  dismissable?: boolean;
}

/** Modal window with a title ribbon. Uses <dialog> for focus trapping + Esc. */
export function Modal({ open, onClose, title, children, className, dismissable = true }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissable) onClose();
      }}
      onClick={(e) => {
        if (dismissable && e.target === ref.current) onClose();
      }}
      className="m-auto bg-transparent p-0 backdrop:bg-black/70 backdrop:backdrop-blur-[1px] open:pop-in"
    >
      <div className={cn("frame-wood relative mt-6 w-[min(92vw,380px)] text-[#f4ecd8]", className)}>
        <div className="absolute -top-[34px] left-1/2 -translate-x-1/2 whitespace-nowrap">
          <Ribbon>{title}</Ribbon>
        </div>
        {dismissable && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="btn-pixel absolute -right-5 -top-5 h-8 w-8 bg-[#c9423a] text-[14px] leading-none text-white"
          >
            ✕
          </button>
        )}
        <div className="pt-3">{children}</div>
      </div>
    </dialog>
  );
}
