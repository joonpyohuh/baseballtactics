"use client";
import { Heart, Settings } from "lucide-react";
import { ECONOMY, stageOf, roundOf } from "@/sim";
import { useGame } from "@/store/gameStore";
import { LOGO_SRC } from "@/lib/client/assets";

/** Stage tracker: the five rounds of the current stage, results of the ones played. */
export function RoundBar() {
  const game = useGame((s) => s.game)!;
  const openSheet = useGame((s) => s.openSheet);
  const stage = stageOf(game.matchIndex);
  const round = roundOf(game.matchIndex);
  const results = new Map(game.history.filter((h) => h.stage === stage).map((h) => [h.round, h.outcome]));
  return (
    <div className="flex h-11 items-center gap-2.5 border-b border-line bg-ink/80 px-3 backdrop-blur">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={LOGO_SRC} alt="BT" className="h-4 w-auto" />
      <span className="num text-[19px] leading-none">{stage}-{round}</span>
      <div className="flex items-center gap-1" aria-label={`스테이지 ${stage} 진행`}>
        {Array.from({ length: ECONOMY.roundsPerStage }, (_, i) => {
          const r = i + 1;
          const o = results.get(r);
          const cur = r === round && !o;
          return (
            <span key={r} className={`grid h-[18px] w-[18px] place-items-center rounded-[5px] text-[9px] font-bold ${
              o === "W" ? "bg-gold text-ink" : o === "L" ? "bg-accent/80 text-white" : o === "D" ? "bg-white/30 text-ink" : cur ? "shadow-[inset_0_0_0_1.5px_#eef2fa]" : "bg-white/8"}`}
              aria-label={`${r}라운드 ${o ?? (cur ? "진행 중" : "예정")}`}>
              {o ?? ""}
            </span>
          );
        })}
      </div>
      <span className="ml-auto flex items-center gap-1" aria-label={`체력 ${game.hp}`}>
        <Heart size={14} className="fill-accent text-accent" />
        <span className="num text-[18px] leading-none">{game.hp}</span>
      </span>
      <button aria-label="설정" onClick={() => openSheet({ kind: "settings" })} className="-mr-1.5 grid h-9 w-9 place-items-center rounded-full text-muted active:bg-white/5">
        <Settings size={17} />
      </button>
    </div>
  );
}
