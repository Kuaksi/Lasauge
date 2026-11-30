"use client";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { cn } from "./cn";

type ToastKind = "info" | "success" | "error" | "loot";
interface ToastItem { id: number; message: ReactNode; kind: ToastKind }

const ToastContext = createContext<(message: ReactNode, kind?: ToastKind) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((message: ReactNode, kind: ToastKind = "info") => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs.slice(-3), { id, message, kind }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 4500);
  }, []);
  const colors: Record<ToastKind, string> = {
    info: "bg-night-700",
    success: "bg-[#2f7a3a]",
    error: "bg-[#8f2a2a]",
    loot: "bg-[#5a3a8f]",
  };
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-3">
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className={cn("pop-in pointer-events-auto flex max-w-[400px] items-start gap-2 border-[3px] border-[#1d2224] py-2 pl-3 pr-1.5 text-[14px] text-white shadow-[0_4px_0_#1d2224]", colors[t.kind])}
          >
            <span className="flex-1">{t.message}</span>
            <button type="button" aria-label="Dismiss" onClick={() => setItems((xs) => xs.filter((x) => x.id !== t.id))} className="-my-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded bg-black/25 text-[13px] leading-none">✕</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
