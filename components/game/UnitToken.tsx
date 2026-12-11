"use client";
import { memo } from "react";
import { AlertTriangle } from "lucide-react";
import { getPlayer } from "@/sim";
import type { FitLevel, PlayerInstance } from "@/sim";
import { COST_COLOR } from "@/lib/client/assets";
import { StarRow, Uniform } from "./PlayerCard";

interface Props {
  inst: PlayerInstance;
  fit?: FitLevel;
  label?: string;
  selected?: boolean;
  dimmed?: boolean;
  hint?: "good" | "warn" | null;
  merged?: boolean;
  onTap: () => void;
}

/** Compact unit marker used on the field and the bench. Cost = colour rule under the nameplate; stars = gold stars. */
function UnitTokenImpl({ inst, fit, label, selected, dimmed, hint, onTap }: Props) {
  const p = getPlayer(inst.playerId);
  const warn = fit === "none" || fit === "sub";
  return (
    <button
      onClick={onTap}
      data-testid={`unit-${inst.instanceId}`}
      aria-label={`${p.name} ${inst.stars}성 ${p.cost}코스트${warn ? " 포지션 부적합" : ""}`}
      className={`no-select group relative flex w-[58px] flex-col items-center transition-[transform,opacity] duration-150 ${selected ? "-translate-y-1" : ""} ${dimmed ? "opacity-35" : ""}`}
    >
      <div className={`relative h-[38px] w-[46px] ${selected ? "drop-shadow-[0_0_8px_rgba(232,50,63,0.9)]" : "drop-shadow-[0_3px_4px_rgba(0,0,0,0.55)]"}`}>
        <Uniform teamId={p.teamId} cost={p.cost} className="h-full w-full object-contain" />
        {inst.stars > 1 && <StarRow stars={inst.stars} size={9} className="absolute -top-1 left-1/2 -translate-x-1/2" />}
        {warn && (
          <span className={`absolute -right-1 top-0 grid h-[15px] w-[15px] place-items-center rounded-full ${fit === "none" ? "bg-warn" : "bg-[#d9c24a]"} text-ink`} aria-hidden>
            <AlertTriangle size={9} strokeWidth={3} />
          </span>
        )}
      </div>
      <div className={`relative mt-[1px] w-full overflow-hidden rounded-[5px] bg-[#0b1222]/92 px-1 pb-[3px] pt-[2px] ${selected ? "shadow-[0_0_0_1.5px_#e8323f]" : hint === "good" ? "shadow-[0_0_0_1px_rgba(61,220,151,0.7)]" : hint === "warn" ? "shadow-[0_0_0_1px_rgba(255,181,71,0.7)]" : "shadow-[0_0_0_1px_rgba(255,255,255,0.08)]"}`}>
        <div className="truncate text-center text-[11px] font-semibold leading-[1.25] tracking-[-0.04em]">{p.name}</div>
        <div className="flex items-center justify-center gap-1 leading-none">
          {label && <span className={`num text-[10px] ${warn ? (fit === "none" ? "text-warn" : "text-[#e6d36a]") : "text-muted"}`}>{label}</span>}
          <span className="num text-[10px] text-dim">{p.mainPosition}</span>
        </div>
        <span className="absolute inset-x-0 bottom-0 h-[2px]" style={{ background: COST_COLOR[p.cost] }} />
      </div>
    </button>
  );
}
export const UnitToken = memo(UnitTokenImpl);
