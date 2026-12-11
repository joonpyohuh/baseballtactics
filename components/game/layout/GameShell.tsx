"use client";

/**
 * One layout for preparation and battle, so the board never moves between phases:
 *   top bar · [chem rail | board] · bottom panel
 */
export function GameShell({ top, rail, board, bottom }: { top: React.ReactNode; rail: React.ReactNode; board: React.ReactNode; bottom: React.ReactNode }) {
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="relative z-20 shrink-0" style={{ paddingTop: "var(--safe-top)" }}>{top}</div>
      <div className="relative flex min-h-0 flex-1">
        <aside className="relative z-10 w-[52px] shrink-0">{rail}</aside>
        <div className="relative min-w-0 flex-1">{board}</div>
      </div>
      <div className="relative z-20 shrink-0" style={{ paddingBottom: "var(--safe-bottom)" }}>{bottom}</div>
    </div>
  );
}
