"use client";
import { getPlayer } from "@/sim";
import { useGame } from "@/store/gameStore";
import { StarRow, Uniform } from "./PlayerCard";

/** Short feedback toasts. Pointer-events off so they never block play. */
export function FxLayer() {
  const fx = useGame((s) => s.fx);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[calc(var(--safe-top)+86px)] z-50 flex flex-col items-center gap-2 px-4" aria-live="polite">
      {fx.map((f) => {
        if (f.kind === "error") {
          return <div key={f.id} className="anim-rise rounded-full bg-[#2a0f14]/95 px-4 py-2 text-[13px] font-semibold text-[#ff9aa2] shadow-[0_0_0_1px_rgba(255,90,100,0.35)]">{f.text}</div>;
        }
        if (f.kind === "levelup") {
          return <div key={f.id} className="anim-rise rounded-full bg-[#10223f]/95 px-4 py-2 text-[13px] font-semibold text-[#9cc3ff] shadow-[0_0_0_1px_rgba(127,178,255,0.4)]">{f.text} · <span className="font-normal text-[#9cc3ff]/80">{f.sub}</span></div>;
        }
        if (f.kind === "chem") {
          return (
            <div key={f.id} className="anim-pop relative w-full max-w-[360px] overflow-hidden rounded-[12px] bg-[#0b1426]/95 py-2.5 pl-4 pr-3 shadow-[0_12px_40px_rgba(0,0,0,0.6)]" style={{ boxShadow: `inset 0 0 0 1px ${f.color}88, 0 12px 40px rgba(0,0,0,0.6)` }}>
              <span className="absolute inset-y-0 left-0 w-1" style={{ background: f.color }} />
              <div className="label text-[9px]" style={{ color: f.color }}>Team Chem Active</div>
              <div className="mt-1 text-[16px] font-extrabold tracking-[-0.03em]">{f.text}</div>
              <div className="text-[12px] text-muted">{f.sub}</div>
            </div>
          );
        }
        const p = f.playerId ? getPlayer(f.playerId) : null;
        return (
          <div key={f.id} className="anim-pop flex items-center gap-3 rounded-[14px] bg-[#0b1426]/95 py-2 pl-2 pr-4 shadow-[0_12px_40px_rgba(0,0,0,0.6)]"
            style={{ boxShadow: `inset 0 0 0 1px ${f.kind === "legend" ? f.color : "rgba(240,192,80,0.55)"}, 0 12px 40px rgba(0,0,0,0.6)` }}>
            {p && <Uniform teamId={p.teamId} cost={p.cost} className="h-11 w-12 object-contain" />}
            <div>
              <div className="flex items-center gap-1.5 text-[14px] font-extrabold tracking-[-0.02em]" style={{ color: f.kind === "legend" ? f.color : "#f0c050" }}>
                {f.text} {f.stars && <StarRow stars={f.stars as 2 | 3} size={12} />}
              </div>
              <div className="text-[12.5px] text-fg/85">{f.sub}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
