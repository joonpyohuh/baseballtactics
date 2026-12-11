"use client";
import { useMemo } from "react";
import { computeChemistry, computeTraits, getTeam, getTrait } from "@/sim";
import { useGame } from "@/store/gameStore";

/** Team chemistry first (primary hierarchy), traits after a divider in a quieter style. */
export function ChemStrip() {
  const game = useGame((s) => s.game)!;
  const openSheet = useGame((s) => s.openSheet);
  const chem = useMemo(() => computeChemistry(game.units, game.field).filter((c) => c.count > 0)
    .sort((a, b) => b.activeIndex - a.activeIndex || b.count - a.count || (a.teamId < b.teamId ? -1 : 1)), [game.units, game.field]);
  const traits = useMemo(() => computeTraits(game.units, game.field).filter((t) => t.activeTier)
    .sort((a, b) => b.activeIndex - a.activeIndex || b.count - a.count), [game.units, game.field]);

  return (
    <button onClick={() => openSheet({ kind: "chem" })} className="block w-full text-left" aria-label="팀 케미스트리 상세" data-testid="chem-strip">
      <div className="flex items-center justify-between px-3 pb-1.5">
        <span className="label text-muted">Team Chemistry</span>
        <span className="text-[11px] text-dim">탭하여 상세</span>
      </div>
      <div className="scroll-x flex gap-1.5 px-3 pb-1">
        {chem.length === 0 && <span className="py-2 text-[12px] text-dim">필드에 같은 구단 선수 2명을 배치하면 케미스트리가 발동합니다</span>}
        {chem.map((c) => {
          const t = getTeam(c.teamId);
          const active = c.activeIndex >= 0;
          const next = c.nextTier?.count;
          return (
            <div key={c.teamId} className={`relative flex shrink-0 flex-col justify-center gap-1 overflow-hidden rounded-[8px] py-1.5 pl-2.5 pr-2.5 ${active ? "bg-panel-2" : "bg-panel/60"} hairline`}
              style={active ? { boxShadow: `inset 0 0 0 1px ${t.primary}66` } : undefined}>
              <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: active ? t.primary : "#3a4459" }} />
              <div className="flex items-baseline gap-1.5">
                <span className={`text-[12.5px] font-bold tracking-[-0.03em] ${active ? "text-fg" : "text-muted"}`}>{t.chemName}</span>
                <span className="num text-[13px] leading-none" style={{ color: active ? t.primary : "#6b768e" }}>{c.count}</span>
                <span className="num text-[11px] leading-none text-dim">/{next ?? 10}</span>
              </div>
              <div className="flex gap-[3px]">
                {[2, 4, 6, 8, 10].map((n, i) => (
                  <span key={n} className="h-[3px] w-[10px] rounded-full" style={{ background: i <= c.activeIndex ? t.primary : "rgba(255,255,255,0.12)" }} />
                ))}
              </div>
            </div>
          );
        })}
        {traits.length > 0 && <span className="mx-0.5 w-px shrink-0 self-stretch bg-line" />}
        {traits.map((tr) => (
          <div key={tr.traitId} className="flex shrink-0 items-center gap-1 self-center rounded-full bg-panel/70 px-2.5 py-1 hairline">
            <span className="text-[11px] font-medium text-muted">{getTrait(tr.traitId).nameKo}</span>
            <span className="num text-[11px] text-fg/80">{tr.count}</span>
          </div>
        ))}
      </div>
    </button>
  );
}
