"use client";
import { useEffect, useState } from "react";
import { ArrowUpCircle, Armchair, Coins, Info, Lock, LockOpen, RefreshCw, Search, X } from "lucide-react";
import { ECONOMY, fieldSlotOf, getPlayer, sellValue, shopOdds, xpToNext } from "@/sim";
import type { Cost } from "@/sim";
import { useGame } from "@/store/gameStore";
import { COST_COLOR } from "@/lib/client/assets";
import { Coin } from "@/components/ui/Button";
import { PlayerCard, StarRow } from "./PlayerCard";
import { useDrag } from "./drag";

/** While a unit is selected or dragged, the shop turns into the sell zone (drop here or confirm). */
function SellZone({ id }: { id: string }) {
  const game = useGame((s) => s.game)!;
  const dispatch = useGame((s) => s.dispatch);
  const select = useGame((s) => s.select);
  const openSheet = useGame((s) => s.openSheet);
  const dragging = useDrag((s) => s.id !== null);
  const hot = useDrag((s) => s.over === "sell");
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!confirm) return;
    const t = setTimeout(() => setConfirm(false), 2500);
    return () => clearTimeout(t);
  }, [confirm]);
  const inst = game.units.find((u) => u.instanceId === id);
  if (!inst) return null;
  const p = getPlayer(inst.playerId);
  const value = sellValue(p.cost, inst.stars);
  const onField = !!fieldSlotOf(game, id);
  const free = game.bench.indexOf(null);
  return (
    <div data-drop="sell" data-testid="selection-bar"
      className={`absolute inset-0 z-10 flex flex-col justify-center gap-2 px-3 transition-colors ${hot ? "bg-[#4a0f17]" : "bg-[#170b12]"}`}
      style={{ boxShadow: `inset 0 0 0 ${hot ? 2 : 1}px rgba(232,50,63,${hot ? 0.9 : 0.4})` }}>
      <div className="flex items-center justify-center gap-2 text-center">
        <Coins size={18} className="text-gold" />
        <span className="text-[15px] font-bold tracking-[-0.02em]">{dragging ? "여기에 놓으면 판매" : `${p.name} 판매`}</span>
        <span className="num text-[18px] text-gold">+{value}</span>
        <StarRow stars={inst.stars} size={11} />
      </div>
      {!dragging && (
        <div className="flex items-center justify-center gap-1.5">
          <button onClick={() => select(null)} aria-label="취소" className="grid h-11 w-11 place-items-center rounded-[10px] bg-panel-3"><X size={17} /></button>
          <button onClick={() => openSheet({ kind: "detail", instanceId: id })} aria-label="상세" className="grid h-11 w-11 place-items-center rounded-[10px] bg-panel-3"><Search size={17} /></button>
          {onField && (
            <button disabled={free < 0} onClick={() => { if (!dispatch({ t: "Move", instanceId: id, to: { zone: "bench", index: free } })) select(null); }}
              aria-label="벤치로" className="grid h-11 w-11 place-items-center rounded-[10px] bg-panel-3 disabled:opacity-40"><Armchair size={17} /></button>
          )}
          <button data-testid="sell-btn" onClick={() => { if (!confirm) { setConfirm(true); return; } if (!dispatch({ t: "Sell", instanceId: id })) select(null); }}
            className={`flex h-11 items-center gap-1.5 rounded-[10px] px-4 text-[14px] font-semibold ${confirm ? "bg-accent text-white" : "bg-panel-3 text-[#ff8f98]"}`}>
            {confirm ? "판매 확정" : "판매"} <span className="num">+{value}</span>
          </button>
        </div>
      )}
      {!dragging && <p className="text-center text-[11px] text-dim">자리를 탭해 배치 · 선수를 끌어 옮기거나 여기로 끌어 판매</p>}
    </div>
  );
}

function EconomyBar() {
  const game = useGame((s) => s.game)!;
  const dispatch = useGame((s) => s.dispatch);
  const openSheet = useGame((s) => s.openSheet);
  const need = xpToNext(game.level);
  const pct = need ? Math.min(100, (game.xp / need) * 100) : 100;
  const odds = shopOdds(game.level);
  return (
    <div className="flex items-stretch gap-1.5 px-1.5 pt-1.5">
      <button onClick={() => dispatch({ t: "BuyXp" })} disabled={game.level >= ECONOMY.maxLevel} data-testid="xp-btn"
        className="flex w-[54px] shrink-0 flex-col items-center justify-center rounded-[9px] bg-[#13254a] py-1 hairline active:brightness-125 disabled:opacity-40" aria-label={`경험치 구매 ${ECONOMY.xpCost}골드`}>
        <ArrowUpCircle size={15} className="text-[#7fb2ff]" />
        <span className="mt-0.5 flex items-center gap-0.5 text-[10.5px] font-semibold">XP <Coin size={8} /><span className="num">{ECONOMY.xpCost}</span></span>
      </button>
      <button onClick={() => openSheet({ kind: "odds" })} className="flex min-w-0 flex-1 flex-col justify-center gap-1 rounded-[9px] bg-panel-2 px-2.5 py-1 text-left hairline" aria-label="레벨 및 상점 확률">
        <span className="flex items-baseline gap-1.5">
          <span className="num text-[15px] leading-none">Lv.{game.level}</span>
          <span className="num text-[10.5px] leading-none text-muted" data-testid="xp">{need ? `${game.xp}/${need}` : "MAX"}</span>
          <span className="ml-auto flex gap-1.5">
            {odds.map((o, i) => o > 0 && (
              <span key={i} className="flex items-center gap-[2px]"><span className="h-[5px] w-[5px] rounded-full" style={{ background: COST_COLOR[(i + 1) as Cost] }} /><span className="num text-[10px] text-muted">{o}</span></span>
            ))}
          </span>
        </span>
        <span className="relative h-[4px] overflow-hidden rounded-full bg-white/8">
          <span className="absolute inset-y-0 left-0 rounded-full bg-[#5aa2ff] transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-1 rounded-[9px] bg-panel-2 px-2.5 hairline" aria-label={`골드 ${game.gold}`}>
        <Coin size={14} />
        <span className="num text-[19px] leading-none text-gold" data-testid="gold">{game.gold}</span>
      </div>
      <button onClick={() => dispatch({ t: "ToggleLock" })} aria-pressed={game.shop.locked} aria-label={game.shop.locked ? "상점 잠금 해제" : "상점 잠금"} data-testid="lock-btn"
        className={`grid w-9 shrink-0 place-items-center rounded-[9px] hairline ${game.shop.locked ? "bg-[#1b2c4d] text-[#9cc3ff]" : "bg-panel-2 text-muted"}`}>
        {game.shop.locked ? <Lock size={15} /> : <LockOpen size={15} />}
      </button>
      <button onClick={() => dispatch({ t: "Reroll" })} data-testid="reroll-btn"
        className="flex w-[54px] shrink-0 flex-col items-center justify-center rounded-[9px] bg-panel-2 py-1 hairline active:bg-panel-3" aria-label={`리롤 ${ECONOMY.rerollCost}골드`}>
        <RefreshCw size={15} />
        <span className="mt-0.5 flex items-center gap-0.5 text-[10.5px] font-semibold">리롤 <Coin size={8} /><span className="num">{ECONOMY.rerollCost}</span></span>
      </button>
    </div>
  );
}

export function ShopPanel() {
  const game = useGame((s) => s.game)!;
  const dispatch = useGame((s) => s.dispatch);
  const openSheet = useGame((s) => s.openSheet);
  const selected = useGame((s) => s.selected);
  const dragId = useDrag((s) => s.id);
  const sellId = dragId ?? selected;
  return (
    <section aria-label="선수 상점" className="relative border-t border-line bg-[#080d19]/95 pb-1.5 backdrop-blur">
      <EconomyBar />
      <div className={`mt-1.5 grid grid-cols-5 gap-1 px-1.5 ${game.shop.locked ? "rounded-[10px] shadow-[inset_0_0_0_1px_rgba(127,178,255,0.45)]" : ""}`} data-testid="shop">
        {game.shop.slots.map((id, i) => {
          if (!id) {
            return (
              <div key={`e${i}`} className="flex flex-col">
                <div className="grid aspect-[278/428] place-items-center rounded-[8px] border border-dashed border-white/10"><span className="label text-[9px] text-dim">Sold</span></div>
                <div className="h-[30px]" />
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
              <button onClick={() => openSheet({ kind: "detail", playerId: id, shopSlot: i })} className="flex min-h-[30px] flex-col items-start pt-0.5 text-left" aria-label={`${p.name} 상세 정보`}>
                <span className="flex w-full items-center gap-1">
                  <span className="truncate text-[11px] font-semibold leading-tight tracking-[-0.04em]">{p.name}</span>
                  <Info size={9} className="shrink-0 text-dim" />
                </span>
                <span className="flex items-center gap-1 leading-none">
                  <Coin size={8} />
                  <span className={`num text-[10.5px] ${afford ? "text-gold" : "text-accent"}`}>{p.cost}</span>
                  <span className="num text-[10px] text-dim">{p.mainPosition}</span>
                </span>
              </button>
            </div>
          );
        })}
      </div>
      {sellId && <SellZone key={sellId} id={sellId} />}
    </section>
  );
}
