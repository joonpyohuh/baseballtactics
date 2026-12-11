"use client";
import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import {
  computeChemistry, computeTraits, ECONOMY, getChemistry, getPlayer, getTeam, getTrait, isPitcher, strengthRating,
  recommendOrder, remainingByCost, scaledStats, xpToNext, LINEUP_SLOTS,
} from "@/sim";
import type { BatterStats, Cost, PlayerInstance } from "@/sim";
import { useGame } from "@/store/gameStore";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { COST_COLOR } from "@/lib/client/assets";
import { TRAIT_SHORT } from "@/lib/client/labels";
import { StarRow, TeamCrest, Uniform } from "../PlayerCard";

export function ChemSheet() {
  const game = useGame((s) => s.game)!;
  const close = useGame((s) => s.closeSheet);
  const chem = computeChemistry(game.units, game.field).sort((a, b) => b.activeIndex - a.activeIndex || b.count - a.count);
  const traits = computeTraits(game.units, game.field).filter((t) => t.count > 0).sort((a, b) => b.activeIndex - a.activeIndex || b.count - a.count);
  const name = (id: string) => getPlayer(game.units.find((u) => u.instanceId === id)!.playerId).name;
  const present = chem.filter((c) => c.count > 0);
  const absent = chem.filter((c) => c.count === 0);
  return (
    <Sheet title="팀 케미스트리" kicker="필드 10명 기준 · 벤치 제외" onClose={close} tall>
      <p className="mb-4 text-[12.5px] leading-relaxed text-muted">같은 구단 선수를 2·4·6·8·10명 배치하면 가장 높은 단계의 효과가 적용됩니다. 성급은 인원 수에 영향을 주지 않습니다.</p>
      <div className="space-y-2.5">
        {present.map((c) => {
          const t = getTeam(c.teamId);
          return (
            <div key={c.teamId} className="overflow-hidden rounded-[12px] bg-panel-2" style={c.activeIndex >= 0 ? { boxShadow: `inset 0 0 0 1px ${t.primary}55` } : undefined}>
              <div className="flex items-center gap-2.5 px-3.5 pt-3">
                <TeamCrest teamId={c.teamId} size={22} />
                <div className="min-w-0">
                  <div className="font-bold tracking-[-0.03em]">{t.chemName}</div>
                  <div className="text-[11.5px] text-muted">{t.city} {t.nameKo} · {t.chemSummary}</div>
                </div>
                <div className="ml-auto text-right">
                  <span className="num text-[22px] leading-none" style={{ color: c.activeIndex >= 0 ? t.primary : "#6b768e" }}>{c.count}</span>
                  <span className="num text-[13px] text-dim">/{c.nextTier?.count ?? 10}</span>
                </div>
              </div>
              <ul className="space-y-1 px-3.5 pb-2.5 pt-2.5">
                {getChemistry(c.teamId).tiers.map((tier, i) => (
                  <li key={tier.count} className={`flex gap-2.5 text-[12.5px] leading-snug ${i === c.activeIndex ? "text-fg" : i < c.activeIndex ? "text-muted" : "text-dim"}`}>
                    <span className="num w-5 shrink-0 text-[13px]" style={{ color: i <= c.activeIndex ? t.primary : undefined }}>{tier.count}</span>
                    <span>{tier.label}</span>
                  </li>
                ))}
              </ul>
              <div className="border-t border-line px-3.5 py-2 text-[11.5px] text-muted">{c.contributors.map(name).join(" · ")}</div>
            </div>
          );
        })}
      </div>
      {absent.length > 0 && (
        <>
          <h3 className="label-ko mb-2 mt-6 text-muted">미배치 구단</h3>
          <div className="grid grid-cols-2 gap-1.5">
            {absent.map((c) => {
              const t = getTeam(c.teamId);
              return (
                <div key={c.teamId} className="flex items-center gap-2 rounded-[9px] bg-panel-2/60 px-2.5 py-2">
                  <TeamCrest teamId={c.teamId} size={16} />
                  <div className="min-w-0 leading-tight">
                    <div className="truncate text-[12.5px] font-semibold">{t.chemName}</div>
                    <div className="truncate text-[11px] text-dim">{t.chemSummary}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
      <h3 className="label-ko mb-2 mt-6 text-muted">서브 시너지 · 플레이스타일</h3>
      {traits.length === 0 && <p className="text-[12.5px] text-dim">해당 없음</p>}
      <div className="space-y-1.5">
        {traits.map((tr) => {
          const def = getTrait(tr.traitId);
          return (
            <div key={tr.traitId} className="flex items-start gap-3 rounded-[9px] bg-panel-2/70 px-3 py-2.5">
              <div className="w-[68px] shrink-0">
                <div className={`text-[13px] font-semibold ${tr.activeTier ? "text-fg" : "text-muted"}`}>{def.nameKo}</div>
                <div className="num text-[12px] text-dim">{tr.count}{def.kind === "batter" ? `/${tr.nextTier?.count ?? def.tiers[def.tiers.length - 1].count}` : ""}</div>
              </div>
              <div className="text-[12px] leading-snug text-muted">{tr.activeTier ? tr.activeTier.label : `${def.tiers[0].count}명부터: ${def.tiers[0].label}`}</div>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

export function OrderSheet() {
  const game = useGame((s) => s.game)!;
  const close = useGame((s) => s.closeSheet);
  const dispatch = useGame((s) => s.dispatch);
  const [pick, setPick] = useState<number | null>(null);
  const byId = new Map(game.units.map((u) => [u.instanceId, u]));
  const slotOf = (id: string) => LINEUP_SLOTS.find((s) => game.field[s] === id);
  const applyRecommended = () => {
    const target = recommendOrder(game.units, game.field);
    let order = [...game.order];
    for (let i = 0; i < target.length; i++) {
      const j = order.indexOf(target[i]);
      if (j !== i && j >= 0) {
        dispatch({ t: "SwapOrder", a: i, b: j });
        [order[i], order[j]] = [order[j], order[i]];
      }
    }
    order = [];
    setPick(null);
  };
  return (
    <Sheet title="타순" kicker="탭 두 번으로 교환 · 화살표로 이동" onClose={close}
      footer={<Button tone="ghost" className="w-full" onClick={applyRecommended}>추천 타순 적용</Button>}>
      <ol className="space-y-1">
        {game.order.map((id, i) => {
          const u = byId.get(id)!;
          const p = getPlayer(u.playerId);
          const st = scaledStats(u) as BatterStats;
          return (
            <li key={id} className={`flex items-center gap-2 rounded-[10px] py-1 pl-1 pr-1 ${pick === i ? "bg-accent/15 shadow-[inset_0_0_0_1px_rgba(232,50,63,0.6)]" : "bg-panel-2"}`}>
              <button className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left" data-testid={`order-row-${i}`}
                onClick={() => {
                  if (pick === null) setPick(i);
                  else { if (pick !== i) dispatch({ t: "SwapOrder", a: pick, b: i }); setPick(null); }
                }}>
                <span className="num w-6 text-center text-[18px] text-muted">{i + 1}</span>
                <Uniform teamId={p.teamId} cost={p.cost} className="h-8 w-9 object-contain" />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5"><span className="truncate text-[13.5px] font-semibold tracking-[-0.03em]">{p.name}</span><StarRow stars={u.stars} size={9} /></span>
                  <span className="num text-[11px] text-muted">{slotOf(id)} · CON {st.contact} POW {st.power} EYE {st.eye} SPD {st.speed}</span>
                </span>
              </button>
              <button aria-label="위로" disabled={i === 0} onClick={() => dispatch({ t: "MoveOrder", index: i, dir: -1 })} className="grid h-11 w-9 place-items-center rounded-[8px] text-muted active:bg-white/5 disabled:opacity-25"><ChevronUp size={18} /></button>
              <button aria-label="아래로" disabled={i === game.order.length - 1} onClick={() => dispatch({ t: "MoveOrder", index: i, dir: 1 })} className="grid h-11 w-9 place-items-center rounded-[8px] text-muted active:bg-white/5 disabled:opacity-25"><ChevronDown size={18} /></button>
            </li>
          );
        })}
      </ol>
    </Sheet>
  );
}

function LineupList({ units, field, order }: { units: PlayerInstance[]; field: Record<string, string | null>; order: string[] }) {
  const byId = new Map(units.map((u) => [u.instanceId, u]));
  const rows = [...order.map((id, i) => ({ id, label: `${i + 1}` })), ...(field.P ? [{ id: field.P, label: "P" }] : [])];
  return (
    <ul className="divide-y divide-line">
      {rows.map(({ id, label }) => {
        const u = byId.get(id);
        if (!u) return null;
        const p = getPlayer(u.playerId);
        const slot = Object.entries(field).find(([, v]) => v === id)?.[0];
        return (
          <li key={id} className="flex items-center gap-2.5 py-2">
            <span className="num w-5 text-center text-[14px] text-muted">{label}</span>
            <Uniform teamId={p.teamId} cost={p.cost} className="h-7 w-8 object-contain" />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[13px] font-semibold tracking-[-0.03em]">{p.name}<StarRow stars={u.stars} size={9} /></span>
              <span className="text-[11px] text-muted">{getTeam(p.teamId).nameKo} · {p.traits.map((t) => TRAIT_SHORT[t]).join(" · ")}</span>
            </span>
            <span className="num text-[12px] text-muted">{slot}</span>
            <span className="h-4 w-[3px] rounded-full" style={{ background: COST_COLOR[p.cost] }} aria-label={`${p.cost}코스트`} />
          </li>
        );
      })}
    </ul>
  );
}

export function OpponentSheet() {
  const game = useGame((s) => s.game)!;
  const close = useGame((s) => s.closeSheet);
  const opp = game.opponent;
  const chem = computeChemistry(opp.units, opp.field).filter((c) => c.activeTier);
  const mine = strengthRating({ name: "me", units: game.units, field: game.field, order: game.order });
  const theirs = strengthRating(opp);
  const top = [...opp.units].sort((a, b) => getPlayer(b.playerId).cost * 10 + b.stars - (getPlayer(a.playerId).cost * 10 + a.stars)).slice(0, 3);
  return (
    <Sheet title={opp.name} kicker={`상대 팀 · ${opp.archetypeLabel}`} onClose={close} tall>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-[10px] bg-panel-2 px-3.5 py-3">
          <div className="label-ko text-muted">상대 전력</div>
          <div className="num mt-1 text-[30px] leading-none">{theirs}</div>
        </div>
        <div className="rounded-[10px] bg-panel-2 px-3.5 py-3">
          <div className="label-ko text-muted">내 전력</div>
          <div className={`num mt-1 text-[30px] leading-none ${mine >= theirs ? "text-ok" : "text-accent"}`}>{mine}</div>
        </div>
      </div>
      <p className="mt-2 text-[11.5px] leading-relaxed text-dim">전력은 능력치·케미 기반 추정치이며 실제 경기는 타석 단위 시뮬레이션으로 결정됩니다.{opp.handicap < 0 && ` 이 스테이지 AI는 루키 리그 보정(${opp.handicap}%)을 받습니다.`}</p>
      <h3 className="label-ko mb-2 mt-5 text-muted">활성 케미스트리</h3>
      <div className="flex flex-wrap gap-1.5">
        {chem.length === 0 && <span className="text-[12.5px] text-dim">없음</span>}
        {chem.map((c) => {
          const t = getTeam(c.teamId);
          return <span key={c.teamId} className="flex items-center gap-1.5 rounded-full bg-panel-2 py-1 pl-1.5 pr-2.5 text-[12px] font-semibold"><TeamCrest teamId={c.teamId} size={16} />{t.chemName}<span className="num" style={{ color: t.primary }}>{c.count}</span></span>;
        })}
      </div>
      <h3 className="label-ko mb-2 mt-5 text-muted">주요 선수</h3>
      <div className="flex gap-2">
        {top.map((u) => {
          const p = getPlayer(u.playerId);
          return (
            <div key={u.instanceId} className="flex flex-1 items-center gap-2 rounded-[10px] bg-panel-2 p-2">
              <Uniform teamId={p.teamId} cost={p.cost} className="h-9 w-10 object-contain" />
              <div className="min-w-0 leading-tight"><div className="truncate text-[12.5px] font-semibold">{p.name}</div><div className="num text-[11px]" style={{ color: COST_COLOR[p.cost] }}>{p.cost}C {"★".repeat(u.stars)}</div></div>
            </div>
          );
        })}
      </div>
      <h3 className="label-ko mb-1 mt-5 text-muted">라인업</h3>
      <LineupList units={opp.units} field={opp.field} order={opp.order} />
    </Sheet>
  );
}

export function OddsSheet() {
  const game = useGame((s) => s.game)!;
  const close = useGame((s) => s.closeSheet);
  const need = xpToNext(game.level);
  return (
    <Sheet title={`레벨 ${game.level}`} kicker="레벨은 상점 등장 확률만 결정합니다" onClose={close}>
      <div className="mb-4 flex items-center gap-3 rounded-[10px] bg-panel-2 px-3.5 py-3">
        <div className="flex-1">
          <div className="text-[12.5px] text-muted">다음 레벨까지</div>
          <div className="num text-[20px]">{need ? `${game.xp} / ${need} XP` : "MAX"}</div>
        </div>
        <div className="text-right text-[11.5px] leading-relaxed text-muted">경기마다 +{ECONOMY.xpPerRound} XP<br />{ECONOMY.xpCost}G로 +{ECONOMY.xpPerBuy} XP</div>
      </div>
      <table className="w-full text-center">
        <thead>
          <tr className="text-[11px] text-muted">
            <th className="pb-2 text-left font-medium">Lv</th>
            {([1, 2, 3, 4, 5] as Cost[]).map((c) => <th key={c} className="pb-2 font-medium"><span className="num" style={{ color: COST_COLOR[c] }}>{c}C</span></th>)}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: ECONOMY.maxLevel }, (_, i) => i + 1).map((lv) => (
            <tr key={lv} className={lv === game.level ? "bg-panel-3" : ""}>
              <td className={`num py-1.5 pl-2 text-left text-[14px] ${lv === game.level ? "text-fg" : "text-muted"}`}>{lv}</td>
              {ECONOMY.shopOdds[String(lv)].map((o, ci) => (
                <td key={ci} className={`num py-1.5 text-[14px] ${o === 0 ? "text-dim/50" : lv === game.level ? "text-fg" : "text-fg/70"}`}>{o === 0 ? "–" : o}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <h3 className="label-ko mb-2 mt-5 text-muted">남은 선수 풀</h3>
      <div className="grid grid-cols-5 gap-1.5">
        {([1, 2, 3, 4, 5] as Cost[]).map((c) => (
          <div key={c} className="rounded-[8px] bg-panel-2 py-2 text-center">
            <div className="num text-[11px]" style={{ color: COST_COLOR[c] }}>{c}C</div>
            <div className="num text-[16px]">{remainingByCost(game.pool, c)}</div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11.5px] text-dim">상점에 보이는 카드는 풀에서 예약되며, 갱신되면 반환됩니다.</p>
    </Sheet>
  );
}

export function useIsPitcherUnit() {
  return useMemo(() => (u: PlayerInstance) => isPitcher(getPlayer(u.playerId)), []);
}
