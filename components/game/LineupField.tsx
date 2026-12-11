"use client";
import { useMemo } from "react";
import { ListOrdered, Wand2 } from "lucide-react";
import { fitLevel, getPlayer, validateLineup, LINEUP_SLOTS } from "@/sim";
import type { Slot } from "@/sim";
import { useGame } from "@/store/gameStore";
import { TOKEN_POS, pct } from "@/lib/client/field";
import { FieldSvg } from "./FieldSvg";
import { UnitToken } from "./UnitToken";

export function LineupField() {
  const game = useGame((s) => s.game)!;
  const selected = useGame((s) => s.selected);
  const tapUnit = useGame((s) => s.tapUnit);
  const tapFieldSlot = useGame((s) => s.tapFieldSlot);
  const openSheet = useGame((s) => s.openSheet);
  const dispatch = useGame((s) => s.dispatch);
  const byId = useMemo(() => new Map(game.units.map((u) => [u.instanceId, u])), [game.units]);
  const selDef = selected ? getPlayer(byId.get(selected)!.playerId) : null;
  const issues = useMemo(() => validateLineup(game.units, game.field, game.order), [game.units, game.field, game.order]);
  const missing = new Set(issues.map((i) => i.slot));

  return (
    <section className="relative px-2" aria-label="라인업">
      <div className="relative mx-auto aspect-[10/9] w-full max-h-[calc(100dvh-452px)] min-h-[270px]" style={{ maxWidth: "min(100%, calc((100dvh - 452px) * 10 / 9))" }}>
        <FieldSvg className="absolute inset-0 h-full w-full" />
        {LINEUP_SLOTS.map((slot) => {
          const id = game.field[slot];
          const inst = id ? byId.get(id) : undefined;
          const pos = pct(TOKEN_POS[slot]);
          const order = id ? game.order.indexOf(id) : -1;
          const selFit = selDef ? fitLevel(selDef, slot) : null;
          const canTake = selFit !== null && selFit !== "invalid";
          return (
            <div key={slot} className="absolute -translate-x-1/2 -translate-y-1/2" style={pos} data-slot={slot}>
              {slot === "DH" && <div className="label absolute -top-3 left-1/2 -translate-x-1/2 text-[9px] text-muted">DH</div>}
              {inst ? (
                <div className="relative">
                  <UnitToken
                    inst={inst}
                    fit={fitLevel(getPlayer(inst.playerId), slot)}
                    label={order >= 0 ? `${order + 1}번` : "선발"}
                    selected={selected === inst.instanceId}
                    dimmed={!!selDef && selected !== inst.instanceId && !canTake}
                    hint={selDef && selected !== inst.instanceId && canTake ? (selFit === "main" || selFit === "dh" ? "good" : "warn") : null}
                    onTap={() => tapUnit(inst.instanceId)}
                  />
                </div>
              ) : (
                <button
                  onClick={() => tapFieldSlot(slot)}
                  aria-label={`${slot} 빈 자리`}
                  className={`grid h-[58px] w-[54px] place-items-center rounded-[8px] border border-dashed text-center transition-colors ${selDef ? (canTake ? "border-ok/80 bg-ok/10" : "border-white/10 opacity-40") : missing.has(slot) ? "border-accent/70 bg-accent/10" : "border-white/25 bg-black/20"}`}
                >
                  <span className="num text-[15px] text-white/80">{slot}</span>
                </button>
              )}
            </div>
          );
        })}
        <div className="absolute bottom-1 left-1 flex flex-col gap-1.5">
          <button onClick={() => openSheet({ kind: "order" })} className="flex h-9 items-center gap-1.5 rounded-full bg-black/45 px-3 text-[12px] font-semibold backdrop-blur-sm hairline active:bg-black/60" data-testid="order-btn">
            <ListOrdered size={14} /> 타순
          </button>
          <button onClick={() => dispatch({ t: "AutoLineup" })} className="flex h-9 items-center gap-1.5 rounded-full bg-black/45 px-3 text-[12px] font-semibold backdrop-blur-sm hairline active:bg-black/60" data-testid="auto-btn">
            <Wand2 size={14} /> 추천
          </button>
        </div>
      </div>
    </section>
  );
}
