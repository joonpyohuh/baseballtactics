"use client";
import { useMemo, useState, useEffect } from "react";
import { ArrowUpCircle, Lock, LockOpen, Play, RefreshCw, Armchair, Search, Coins } from "lucide-react";
import { ECONOMY, getPlayer, sellValue, validateLineup, fieldSlotOf } from "@/sim";
import { useGame } from "@/store/gameStore";
import { Coin } from "@/components/ui/Button";
import { StarRow } from "./PlayerCard";

function SelectionBar() {
  const game = useGame((s) => s.game)!;
  const selected = useGame((s) => s.selected)!;
  const select = useGame((s) => s.select);
  const dispatch = useGame((s) => s.dispatch);
  const openSheet = useGame((s) => s.openSheet);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!confirm) return;
    const t = setTimeout(() => setConfirm(false), 2500);
    return () => clearTimeout(t);
  }, [confirm]);
  const inst = game.units.find((u) => u.instanceId === selected);
  if (!inst) return null;
  const p = getPlayer(inst.playerId);
  const onField = !!fieldSlotOf(game, selected);
  const value = sellValue(p.cost, inst.stars);
  const free = game.bench.indexOf(null);
  return (
    <div className="anim-rise absolute inset-x-2 bottom-[calc(100%+6px)] z-20 flex items-center gap-1.5 rounded-[12px] bg-panel-2/95 p-1.5 pl-3 shadow-[0_10px_30px_rgba(0,0,0,0.5)] backdrop-blur hairline" data-testid="selection-bar">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-bold tracking-[-0.03em]">{p.name}</span>
          <StarRow stars={inst.stars} size={10} />
        </div>
        <div className="text-[11px] text-muted">자리를 탭해 배치 · 교체</div>
      </div>
      <button onClick={() => openSheet({ kind: "detail", instanceId: selected })} className="grid h-11 w-11 place-items-center rounded-[9px] bg-panel-3 active:brightness-125" aria-label="상세"><Search size={17} /></button>
      {onField && (
        <button disabled={free < 0} onClick={() => { if (!dispatch({ t: "Move", instanceId: selected, to: { zone: "bench", index: free } })) select(null); }}
          className="grid h-11 w-11 place-items-center rounded-[9px] bg-panel-3 active:brightness-125 disabled:opacity-40" aria-label="벤치로"><Armchair size={17} /></button>
      )}
      <button onClick={() => { if (!confirm) { setConfirm(true); return; } if (!dispatch({ t: "Sell", instanceId: selected })) select(null); }}
        data-testid="sell-btn"
        className={`flex h-11 items-center gap-1 rounded-[9px] px-3 text-[13px] font-semibold transition-colors ${confirm ? "bg-accent text-white" : "bg-panel-3 text-[#ff8f98]"}`}>
        <Coins size={15} /> {confirm ? "판매 확정" : "판매"} <span className="num text-[13px]">+{value}</span>
      </button>
    </div>
  );
}

export function ActionBar() {
  const game = useGame((s) => s.game)!;
  const selected = useGame((s) => s.selected);
  const dispatch = useGame((s) => s.dispatch);
  const pushFx = useGame((s) => s.pushFx);
  const issues = useMemo(() => validateLineup(game.units, game.field, game.order), [game.units, game.field, game.order]);
  const maxLevel = game.level >= ECONOMY.maxLevel;
  return (
    <div className="relative z-20 border-t border-line bg-ink/95 px-2 pt-2 backdrop-blur" style={{ paddingBottom: "calc(var(--safe-bottom) + 8px)" }}>
      {selected && <SelectionBar key={selected} />}
      <div className="flex items-stretch gap-1.5">
        <button onClick={() => dispatch({ t: "BuyXp" })} disabled={maxLevel} data-testid="xp-btn"
          className="flex h-[52px] w-[70px] flex-col items-center justify-center rounded-[10px] bg-panel-2 hairline active:bg-panel-3 disabled:opacity-40">
          <ArrowUpCircle size={17} className="text-[#7fb2ff]" />
          <span className="mt-0.5 flex items-center gap-0.5 text-[11px] font-semibold">XP <Coin size={9} /><span className="num">{ECONOMY.xpCost}</span></span>
        </button>
        <button onClick={() => dispatch({ t: "Reroll" })} data-testid="reroll-btn"
          className="flex h-[52px] w-[70px] flex-col items-center justify-center rounded-[10px] bg-panel-2 hairline active:bg-panel-3">
          <RefreshCw size={17} />
          <span className="mt-0.5 flex items-center gap-0.5 text-[11px] font-semibold">리롤 <Coin size={9} /><span className="num">{ECONOMY.rerollCost}</span></span>
        </button>
        <button onClick={() => dispatch({ t: "ToggleLock" })} aria-pressed={game.shop.locked} aria-label={game.shop.locked ? "상점 잠금 해제" : "상점 잠금"} data-testid="lock-btn"
          className={`flex h-[52px] w-[46px] flex-col items-center justify-center rounded-[10px] hairline ${game.shop.locked ? "bg-[#1b2c4d] text-[#9cc3ff]" : "bg-panel-2 text-muted"}`}>
          {game.shop.locked ? <Lock size={17} /> : <LockOpen size={17} />}
          <span className="mt-0.5 text-[10px] font-semibold">{game.shop.locked ? "잠김" : "잠금"}</span>
        </button>
        <button
          onClick={() => {
            if (issues.length) { pushFx({ kind: "error", text: issues[0].message }); return; }
            dispatch({ t: "StartMatch" });
          }}
          data-testid="start-btn"
          className={`relative flex h-[52px] flex-1 items-center justify-center gap-2 rounded-[10px] text-[16px] font-bold tracking-[-0.02em] ${issues.length ? "bg-panel-3 text-muted" : "pulse-cta bg-accent text-white active:brightness-90"}`}>
          <Play size={17} className="fill-current" />
          {issues.length ? `라인업 확인 (${issues.length})` : "경기 시작"}
        </button>
      </div>
    </div>
  );
}
