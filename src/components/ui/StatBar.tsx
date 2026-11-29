import { cn } from "./cn";

const COLORS = { hp: "bg-hp", xp: "bg-xp", stamina: "bg-stamina", essence: "bg-essence" } as const;

export interface StatBarProps {
  value: number;
  max: number;
  kind?: keyof typeof COLORS;
  label: string;
  showText?: boolean;
  className?: string;
}

export function StatBar({ value, max, kind = "hp", label, showText = true, className }: StatBarProps) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={cn("w-full", className)}>
      <div
        className="bar-pixel"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.round(value)}
      >
        <div className={cn("bar-fill", COLORS[kind])} style={{ width: `${pct}%` }} />
        {showText && (
          <span className="absolute inset-0 flex items-center justify-center font-pixel text-[10px] leading-none text-white [text-shadow:1px_1px_0_#000]">
            {Math.round(value)}/{Math.round(max)}
          </span>
        )}
      </div>
    </div>
  );
}
