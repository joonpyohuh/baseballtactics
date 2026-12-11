"use client";
import { FieldSvg } from "../FieldSvg";

/** board box height / width (the field is drawn into it with preserveAspectRatio="none") */
export const BOARD_ASPECT = 1.4;

/**
 * The shared board. The field is stretched vertically (~1.55x) to use the portrait height —
 * it reads like a broadcast view from behind home plate. Children are positioned in % of this box,
 * so prep tokens, fielders, runners and ball paths all share one coordinate system.
 */
export function BoardFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 flex items-end justify-center overflow-hidden pr-1">
      <div className="relative aspect-[10/14] max-h-full w-full" data-testid="board">
        <FieldSvg stadium stretch className="absolute inset-0 h-full w-full" />
        {children}
      </div>
    </div>
  );
}
