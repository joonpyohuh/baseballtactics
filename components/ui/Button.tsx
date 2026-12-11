"use client";
import type { ButtonHTMLAttributes } from "react";

type Tone = "primary" | "ghost" | "danger" | "quiet";

export function Button({ tone = "ghost", className = "", children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  const tones: Record<Tone, string> = {
    primary: "bg-accent text-white active:brightness-90 disabled:bg-panel-3 disabled:text-dim",
    ghost: "bg-panel-2 text-fg hairline active:bg-panel-3 disabled:text-dim",
    danger: "bg-transparent text-[#ff7a85] shadow-[inset_0_0_0_1px_rgba(255,90,100,0.35)] active:bg-[#ff5a64]/10",
    quiet: "bg-transparent text-muted active:bg-white/5",
  };
  return (
    <button {...rest} className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] px-4 text-[14px] font-semibold tracking-[-0.015em] transition-[filter,background] disabled:cursor-not-allowed ${tones[tone]} ${className}`}>
      {children}
    </button>
  );
}

export function Coin({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden className="shrink-0">
      <circle cx="8" cy="8" r="7" fill="#f0c050" />
      <circle cx="8" cy="8" r="4.6" fill="none" stroke="#9a6d10" strokeWidth="1.3" />
    </svg>
  );
}
