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
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 3500);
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
            className={cn("pop-in pointer-events-auto max-w-[400px] border-[3px] border-[#1d2224] px-3 py-2 text-[14px] text-white shadow-[0_4px_0_#1d2224]", colors[t.kind])}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
