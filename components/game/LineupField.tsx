"use client";
import { useMemo } from "react";
import { ChevronLeft, ListOrdered, Play, Wand2 } from "lucide-react";
import { fitLevel, getPlayer, validateLineup, strengthRating, LINEUP_SLOTS } from "@/sim";
import { useGame } from "@/store/gameStore";
import { TOKEN_POS, pct } from "@/lib/client/field";
import { UnitToken } from "./UnitToken";
import { BoardFrame } from "./layout/BoardFrame";
import { useDrag } from "./drag";

export function LineupField() {
  const game = useGame((s) => s.game)!;
  const selected = useGame((s) => s.selected);
  const tapUnit = useGame((s) => s.tapUnit);
  const tapFieldSlot = useGame((s) => s.tapFieldSlot);
  const openSheet = useGame((s) => s.openSheet);
  const dispatch = useGame((s) => s.dispatch);
  const pushFx = useGame((s) => s.pushFx);
  const dragId = useDrag((s) => s.id);
  const over = useDrag((s) => s.over);
  const byId = useMemo(() => new Map(game.units.map((u) => [u.instanceId, u])), [game.units]);
  const active = dragId ?? selected;
  const selDef = active && byId.get(active) ? getPlayer(byId.get(active)!.playerId) : null;
  const issues = useMemo(() => validateLineup(game.units, game.field, game.order), [game.units, game.field, game.order]);
  const missing = new Set(issues.map((i) => i.slot));
  const opp = strengthRating(game.opponent);

  return (
    <BoardFrame>
      {LINEUP_SLOTS.map((slot) => {
        const id = game.field[slot];
        const inst = id ? byId.get(id) : undefined;
        const order = id ? game.order.indexOf(id) : -1;
        const selFit = selDef ? fitLevel(selDef, slot) : null;
        const canTake = selFit !== null && selFit !== "invalid";
        const hovered = over === `field:${slot}`;
        return (
          <div key={slot} className="absolute -translate-x-1/2 -translate-y-1/2" style={pct(TOKEN_POS[slot])} data-slot={slot} data-drop={`field:${slot}`}>
            {slot === "DH" && <div className="label absolute -top-3 left-1/2 -translate-x-1/2 text-[9px] text-muted">DH</div>}
            <div className={`rounded-[10px] transition-shadow ${hovered ? (canTake ? "shadow-[0_0_0_2px_#3ddc97]" : "shadow-[0_0_0_2px_#e8323f]") : ""}`}>
              {inst ? (
                <UnitToken
                  inst={inst}
                  fit={fitLevel(getPlayer(inst.playerId), slot)}
                  label={order >= 0 ? `${order + 1}번` : "선발"}
                  selected={selected === inst.instanceId}
                  dimmed={!!selDef && active !== inst.instanceId && !canTake}
                  hint={selDef && active !== inst.instanceId && canTake ? (selFit === "main" || selFit === "dh" ? "good" : "warn") : null}
                  onTap={() => tapUnit(inst.instanceId)}
                />
              ) : (
                <button onClick={() => tapFieldSlot(slot)} aria-label={`${slot} 빈 자리`}
                  className={`grid h-[52px] w-[50px] place-items-center rounded-[8px] border border-dashed text-center transition-colors ${selDef ? (canTake ? "border-ok/80 bg-ok/10" : "border-white/10 opacity-40") : missing.has(slot) ? "border-accent/70 bg-accent/10" : "border-white/25 bg-black/20"}`}>
                  <span className="num text-[14px] text-white/80">{slot}</span>
                </button>
              )}
            </div>
          </div>
        );
      })}

      {/* lineup tools: left foul territory, which is always empty */}
      <div className="absolute left-0.5 top-[29%] flex flex-col gap-1.5">
        <button onClick={() => openSheet({ kind: "order" })} className="flex h-10 w-10 flex-col items-center justify-center rounded-[10px] bg-black/50 text-[9.5px] font-semibold backdrop-blur-sm hairline active:bg-black/70" data-testid="order-btn">
          <ListOrdered size={15} /> 타순
        </button>
        <button onClick={() => dispatch({ t: "AutoLineup" })} className="flex h-10 w-10 flex-col items-center justify-center rounded-[10px] bg-black/50 text-[9.5px] font-semibold backdrop-blur-sm hairline active:bg-black/70" data-testid="auto-btn">
          <Wand2 size={15} /> 추천
        </button>
      </div>

      {/* start: bottom-right, under the thumb */}
      <button
        onClick={() => { if (issues.length) { pushFx({ kind: "error", text: issues[0].message }); return; } dispatch({ t: "StartMatch" }); }}
        data-testid="start-btn"
        className={`absolute bottom-1.5 right-1 flex h-11 items-center gap-1.5 rounded-full pl-3.5 pr-4 text-[14px] font-bold tracking-[-0.02em] ${issues.length ? "bg-panel-3 text-muted" : "pulse-cta bg-accent text-white active:brightness-90"}`}>
        <Play size={15} className="fill-current" />
        {issues.length ? `라인업 확인 ${issues.length}` : "경기 시작"}
      </button>

      {/* opponent tab on the right edge */}
      <button onClick={() => openSheet({ kind: "opponent" })} aria-label="상대 팀 정보"
        className="absolute right-0 top-1.5 flex max-w-[40%] items-center gap-1 rounded-l-full bg-black/55 py-1.5 pl-2 pr-2.5 backdrop-blur-sm hairline active:bg-black/70">
        <ChevronLeft size={13} className="text-muted" />
        <span className="label text-[9px] text-accent">VS</span>
        <span className="truncate text-[11.5px] font-semibold tracking-[-0.02em]">{game.opponent.name}</span>
        <span className="num text-[11.5px] text-muted">{opp}</span>
      </button>
    </BoardFrame>
  );
}
