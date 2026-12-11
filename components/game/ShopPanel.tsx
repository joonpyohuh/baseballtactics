"use client";
import { Info, Lock } from "lucide-react";
import { getPlayer, shopOdds } from "@/sim";
import type { Cost } from "@/sim";
import { useGame } from "@/store/gameStore";
import { COST_COLOR } from "@/lib/client/assets";
import { Coin } from "@/components/ui/Button";
import { PlayerCard } from "./PlayerCard";

export function ShopPanel() {
  const game = useGame((s) => s.game)!;
  const dispatch = useGame((s) => s.dispatch);
  const openSheet = useGame((s) => s.openSheet);
  const odds = shopOdds(game.level);
  return (
    <section aria-label="선수 상점" className="px-3 pt-2">
      <div className="flex items-center justify-between pb-1.5">
        <span className="label flex items-center gap-1.5 text-muted">
          Shop {game.shop.locked && <Lock size={11} className="text-[#7fb2ff]" aria-label="잠김" />}
        </span>
        <button onClick={() => openSheet({ kind: "odds" })} className="flex items-center gap-2 py-1" aria-label="상점 확률표">
          {odds.map((o, i) => o > 0 && (
            <span key={i} className="flex items-center gap-[3px]">
              <span className="h-[6px] w-[6px] rounded-full" style={{ background: COST_COLOR[(i + 1) as Cost] }} />
              <span className="num text-[11px] text-muted">{o}</span>
            </span>
          ))}
        </button>
      </div>
      <div className={`grid grid-cols-5 gap-1.5 rounded-[10px] ${game.shop.locked ? "shadow-[0_0_0_1px_rgba(127,178,255,0.45)]" : ""}`} data-testid="shop">
        {game.shop.slots.map((id, i) => {
          if (!id) {
            return (
              <div key={`e${i}`} className="flex flex-col">
                <div className="grid aspect-[278/428] place-items-center rounded-[8px] border border-dashed border-white/10">
                  <span className="label text-[9px] text-dim">Sold</span>
                </div>
                <div className="h-[34px]" />
              </div>
            );
          }
          const p = getPlayer(id);
          const afford = game.gold >= p.cost;
          return (
            <div key={`${i}-${id}`} className="flex min-w-0 flex-col">
              <button onClick={() => dispatch({ t: "Buy", shopSlot: i })} aria-label={`${p.name} 영입 ${p.cost}골드`} data-testid={`shop-${i}`}
                className={`transition-[transform,opacity] active:scale-[0.96] ${afford ? "" : "opacity-45 grayscale-[0.4]"}`}>
                <PlayerCard playerId={id} variant="shop" reveal />
              </button>
              <button onClick={() => openSheet({ kind: "detail", playerId: id, shopSlot: i })} className="flex min-h-[34px] flex-col items-start pt-1 text-left" aria-label={`${p.name} 상세 정보`}>
                <span className="flex w-full items-center gap-1">
                  <span className="truncate text-[11.5px] font-semibold leading-tight tracking-[-0.04em]">{p.name}</span>
                  <Info size={10} className="shrink-0 text-dim" />
                </span>
                <span className="flex items-center gap-1 leading-none">
                  <Coin size={9} />
                  <span className={`num text-[11px] ${afford ? "text-gold" : "text-accent"}`}>{p.cost}</span>
                  <span className="num text-[10px] text-dim">{p.mainPosition}</span>
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
