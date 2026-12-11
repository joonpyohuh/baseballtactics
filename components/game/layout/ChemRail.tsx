"use client";
import { useMemo } from "react";
import { computeChemistry, computeTraits, getTeam, getTrait } from "@/sim";
import type { FieldMap, PlayerInstance } from "@/sim";
import { useGame } from "@/store/gameStore";

/** Vertical chemistry rail on the left of the board. Team chemistry first; traits after, quieter. */
export function ChemRail({ units, field }: { units: PlayerInstance[]; field: FieldMap }) {
  const openSheet = useGame((s) => s.openSheet);
  const prep = useGame((s) => s.game?.phase === "PREPARATION");
  const chem = useMemo(() => computeChemistry(units, field).filter((c) => c.count > 0)
    .sort((a, b) => b.activeIndex - a.activeIndex || b.count - a.count || (a.teamId < b.teamId ? -1 : 1)), [units, field]);
  const traits = useMemo(() => computeTraits(units, field).filter((t) => t.activeTier).sort((a, b) => b.count - a.count), [units, field]);
  return (
    <button onClick={() => prep && openSheet({ kind: "chem" })} className="scroll-y absolute inset-0 flex flex-col items-center gap-1.5 py-2 pl-1.5 text-left" aria-label="팀 케미스트리 상세" data-testid="chem-strip">
      {chem.map((c) => {
        const t = getTeam(c.teamId);
        const active = c.activeIndex >= 0;
        return (
          <div key={c.teamId} className="relative flex w-[46px] shrink-0 flex-col items-center rounded-[9px] pb-1 pt-1.5"
            style={{ background: active ? `linear-gradient(180deg, ${t.primary}33, ${t.primary}10)` : "rgba(255,255,255,0.03)", boxShadow: `inset 0 0 0 1px ${active ? t.primary + "88" : "rgba(255,255,255,0.07)"}` }}
            title={`${t.chemName} ${c.count}/${c.nextTier?.count ?? 10}`}>
            <span className="grid h-6 w-6 place-items-center rounded-[6px] font-[family-name:var(--font-display)] text-[13px] font-bold italic"
              style={{ background: active ? t.primary : "#2a3348", color: active && ["#9ADCF2", "#F5C518", "#A9B4C6"].includes(t.primary) ? "#0b1220" : "#fff" }}>
              {t.emblem}
            </span>
            <span className="mt-0.5 text-[9.5px] font-semibold leading-tight tracking-[-0.04em] text-fg/85">{t.nameKo.split(" ").pop()}</span>
            <span className="num text-[12px] leading-none" style={{ color: active ? t.primary : "#6b768e" }}>
              {c.count}<span className="text-[9px] text-dim">/{c.nextTier?.count ?? 10}</span>
            </span>
            <span className="mt-1 flex gap-[2px]">
              {[2, 4, 6, 8, 10].map((n, i) => <span key={n} className="h-[2px] w-[5px] rounded-full" style={{ background: i <= c.activeIndex ? t.primary : "rgba(255,255,255,0.14)" }} />)}
            </span>
          </div>
        );
      })}
      {chem.length === 0 && <span className="px-1 text-center text-[9.5px] leading-snug text-dim">같은 구단 2명 배치 시 발동</span>}
      {traits.length > 0 && <span className="my-0.5 h-px w-8 shrink-0 bg-line" />}
      {traits.map((tr) => (
        <span key={tr.traitId} className="w-[46px] shrink-0 rounded-[7px] bg-white/[0.04] px-0.5 py-1 text-center leading-tight">
          <span className="block truncate text-[9px] text-muted">{getTrait(tr.traitId).nameKo}</span>
          <span className="num text-[10.5px] text-fg/80">{tr.count}</span>
        </span>
      ))}
    </button>
  );
}
