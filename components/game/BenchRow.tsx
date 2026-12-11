"use client";
import { useMemo } from "react";
import { useGame } from "@/store/gameStore";
import { UnitToken } from "./UnitToken";
import { useDrag } from "./drag";

/** Nine bench slots, always one row, no scrolling. Bench never counts toward chemistry. */
export function BenchRow() {
  const game = useGame((s) => s.game)!;
  const selected = useGame((s) => s.selected);
  const tapUnit = useGame((s) => s.tapUnit);
  const tapBenchSlot = useGame((s) => s.tapBenchSlot);
  const over = useDrag((s) => s.over);
  const dragging = useDrag((s) => s.id !== null);
  const byId = useMemo(() => new Map(game.units.map((u) => [u.instanceId, u])), [game.units]);
  return (
    <section aria-label="벤치" className="grid grid-cols-9 gap-1 px-1.5 pb-1.5 pt-1">
      {game.bench.map((id, i) => {
        const inst = id ? byId.get(id) : undefined;
        const hot = over === `bench:${i}`;
        return (
          <div key={i} className={`h-[46px] rounded-[7px] ${hot ? "shadow-[0_0_0_2px_#3ddc97]" : ""}`} data-bench={i} data-drop={`bench:${i}`}>
            {inst ? (
              <UnitToken compact inst={inst} selected={selected === inst.instanceId} onTap={() => tapUnit(inst.instanceId)} />
            ) : (
              <button onClick={() => tapBenchSlot(i)} aria-label={`벤치 ${i + 1}번 빈 칸`}
                className={`h-full w-full rounded-[7px] border border-dashed ${selected || dragging ? "border-ok/50 bg-ok/5" : "border-white/10"}`} />
            )}
          </div>
        );
      })}
    </section>
  );
}
