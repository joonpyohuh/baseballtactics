"use client";
import { Heart, Settings } from "lucide-react";
import { stageOf, roundOf, xpToNext, strengthRating, totalMatches } from "@/sim";
import { useGame } from "@/store/gameStore";
import { LOGO_SRC } from "@/lib/client/assets";
import { Coin } from "@/components/ui/Button";

export function GameHeader() {
  const game = useGame((s) => s.game)!;
  const openSheet = useGame((s) => s.openSheet);
  const need = xpToNext(game.level);
  const pct = need ? Math.min(100, (game.xp / need) * 100) : 100;
  const oppPower = strengthRating(game.opponent);
  return (
    <header className="relative z-10 px-3 pb-2" style={{ paddingTop: "calc(var(--safe-top) + 8px)" }}>
      <div className="flex h-9 items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={LOGO_SRC} alt="BT" className="h-[18px] w-auto" />
        <div className="flex items-baseline gap-1.5">
          <span className="label text-muted">Stage</span>
          <span className="num text-[20px] leading-none">{stageOf(game.matchIndex)}-{roundOf(game.matchIndex)}</span>
          <span className="num text-[11px] leading-none text-dim">/{totalMatches()}</span>
        </div>
        <div className="ml-auto flex items-center gap-3.5">
          <span className="flex items-center gap-1" aria-label={`체력 ${game.hp}`}>
            <Heart size={14} className="fill-accent text-accent" />
            <span className="num text-[19px] leading-none">{game.hp}</span>
          </span>
          <span className="flex items-center gap-1" aria-label={`골드 ${game.gold}`} data-testid="gold">
            <Coin size={14} />
            <span className="num text-[19px] leading-none text-gold">{game.gold}</span>
          </span>
          <button aria-label="설정" onClick={() => openSheet({ kind: "settings" })} className="-mr-1.5 grid h-9 w-9 place-items-center rounded-full text-muted active:bg-white/5">
            <Settings size={18} />
          </button>
        </div>
      </div>
      <div className="mt-1 flex items-center gap-3">
        <button onClick={() => openSheet({ kind: "odds" })} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-label="레벨 및 상점 확률">
          <span className="num text-[15px] leading-none">Lv.{game.level}</span>
          <span className="relative h-[5px] flex-1 overflow-hidden rounded-full bg-white/8">
            <span className="absolute inset-y-0 left-0 rounded-full bg-[#5aa2ff] transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </span>
          <span className="num text-[11px] leading-none text-muted" data-testid="xp">{need ? `${game.xp}/${need}` : "MAX"}</span>
        </button>
        <button onClick={() => openSheet({ kind: "opponent" })} className="flex h-7 max-w-[52%] items-center gap-1.5 rounded-full bg-panel-2 pl-2.5 pr-3 hairline active:bg-panel-3" aria-label="상대 팀 정보">
          <span className="label text-accent">VS</span>
          <span className="truncate text-[12px] font-semibold tracking-[-0.02em]">{game.opponent.name}</span>
          <span className="num text-[12px] text-muted">{oppPower}</span>
        </button>
      </div>
    </header>
  );
}
