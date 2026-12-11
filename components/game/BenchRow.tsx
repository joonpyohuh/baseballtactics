"use client";
import { useMemo } from "react";
import { useGame } from "@/store/gameStore";
import { UnitToken } from "./UnitToken";

export function BenchRow() {
  const game = useGame((s) => s.game)!;
  const selected = useGame((s) => s.selected);
  const tapUnit = useGame((s) => s.tapUnit);
  const tapBenchSlot = useGame((s) => s.tapBenchSlot);
  const byId = useMemo(() => new Map(game.units.map((u) => [u.instanceId, u])), [game.units]);
  const used = game.bench.filter(Boolean).length;
  return (
    <section aria-label="벤치" className="pt-1">
      <div className="flex items-center justify-between px-3 pb-1">
        <span className="label text-muted">Bench <span className="num ml-1 text-[11px] tracking-normal text-fg/70">{used}/{game.bench.length}</span></span>
        <span className="text-[11px] text-dim">{selected ? "놓을 자리를 탭하세요" : "벤치는 케미에 포함되지 않습니다"}</span>
      </div>
      <div className="scroll-x flex gap-1.5 px-3 pb-1 pt-1.5">
        {game.bench.map((id, i) => {
          const inst = id ? byId.get(id) : undefined;
          return (
            <div key={i} className="shrink-0" data-bench={i}>
              {inst ? (
                <UnitToken inst={inst} selected={selected === inst.instanceId} onTap={() => tapUnit(inst.instanceId)} />
              ) : (
                <button
                  onClick={() => tapBenchSlot(i)}
                  aria-label={`벤치 ${i + 1}번 빈 칸`}
                  className={`h-[62px] w-[58px] rounded-[8px] border border-dashed ${selected ? "border-ok/60 bg-ok/5" : "border-white/12 bg-white/[0.02]"}`}
                />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
