"use client";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

const VARIANTS = {
  gold: "bg-gold-400 text-ink",
  red: "bg-[#c9423a] text-white",
  green: "bg-[#3d9e4a] text-white",
  blue: "bg-[#3a6fc9] text-white",
  wood: "bg-wood-500 text-gold-300",
  dark: "bg-night-700 text-[#f4ecd8]",
} as const;

const SIZES = {
  sm: "px-3 py-1.5 text-[13px]",
  md: "px-4 py-2.5 text-[15px]",
  lg: "px-6 py-3.5 text-[18px]",
} as const;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  icon?: ReactNode;
  block?: boolean;
}

export function Button({ variant = "gold", size = "md", icon, block, className, children, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn("btn-pixel inline-flex items-center justify-center gap-2 select-none", VARIANTS[variant], SIZES[size], block && "w-full", className)}
      {...rest}
    >
      {icon && <span aria-hidden className="leading-none">{icon}</span>}
      {children}
    </button>
  );
}
