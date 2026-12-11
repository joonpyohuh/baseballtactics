"use client";
import { useState } from "react";
import { fitLevel, fieldSlotOf, getChemistry, getPlayer, getTeam, getTrait, isPitcher, sellValue, computeChemistry, ECONOMY } from "@/sim";
import type { BatStat, BatterStats, PitchStat, PitcherStats, Stars } from "@/sim";
import { useGame } from "@/store/gameStore";
import { Sheet } from "@/components/ui/Sheet";
import { Button, Coin } from "@/components/ui/Button";
import { COST_COLOR, COST_LABEL } from "@/lib/client/assets";
import { BAT_STAT_LABEL, PITCH_STAT_LABEL, SLOT_KO } from "@/lib/client/labels";
import { PlayerCard, TeamCrest } from "../PlayerCard";

export function PlayerDetailSheet({ instanceId, playerId, shopSlot }: { instanceId?: string; playerId?: string; shopSlot?: number }) {
  const game = useGame((s) => s.game)!;
  const close = useGame((s) => s.closeSheet);
  const dispatch = useGame((s) => s.dispatch);
  const [confirmSell, setConfirmSell] = useState(false);
  const inst = instanceId ? game.units.find((u) => u.instanceId === instanceId) : undefined;
  const pid = inst?.playerId ?? playerId;
  if (!pid) return null;
  const p = getPlayer(pid);
  const team = getTeam(p.teamId);
  const stars: Stars = inst?.stars ?? 1;
  const mult = ECONOMY.starMultiplier[String(stars)];
  const pitcher = isPitcher(p);
  const slot = inst ? fieldSlotOf(game, inst.instanceId) : null;
  const fit = slot ? fitLevel(p, slot) : null;
  const chem = computeChemistry(game.units, game.field).find((c) => c.teamId === p.teamId)!;
  const tiers = getChemistry(p.teamId).tiers;
  const statKeys = (pitcher ? ["stuff", "control", "break", "stamina", "fielding"] : ["contact", "power", "eye", "speed", "fielding", "arm"]) as (BatStat | PitchStat)[];
  const stats = p.stats as unknown as Record<string, number>;
  const shopId = shopSlot !== undefined ? game.shop.slots[shopSlot] : null;
  const canBuy = shopId === pid && game.phase === "PREPARATION";

  const footer = canBuy ? (
    <Button tone="primary" className="w-full" disabled={game.gold < p.cost} onClick={() => { if (!dispatch({ t: "Buy", shopSlot: shopSlot! })) close(); }}>
      영입 <Coin size={13} /> <span className="num text-[15px]">{p.cost}</span>
    </Button>
  ) : inst && game.phase === "PREPARATION" ? (
    <div className="flex gap-2">
      <Button tone="ghost" className="flex-1" onClick={close}>닫기</Button>
      <Button tone={confirmSell ? "primary" : "danger"} className="flex-1" data-testid="detail-sell"
        onClick={() => { if (!confirmSell) { setConfirmSell(true); return; } if (!dispatch({ t: "Sell", instanceId: inst.instanceId })) close(); }}>
        {confirmSell ? "판매 확정" : "판매"} <Coin size={13} /> <span className="num text-[15px]">+{sellValue(p.cost, stars)}</span>
      </Button>
    </div>
  ) : undefined;

  return (
    <Sheet title={p.name} kicker={`${team.city} ${team.nameKo} · No.${p.number}`} onClose={close} footer={footer} tall>
      <div className="flex gap-4">
        <div className="w-[44%] shrink-0 pt-2"><PlayerCard playerId={pid} stars={stars} variant="detail" reveal /></div>
        <div className="min-w-0 flex-1 pt-1">
          <div className="label" style={{ color: COST_COLOR[p.cost] }}>{p.cost}코스트 · {COST_LABEL[p.cost]}</div>
          {p.nickname && <div className="mt-2 text-[15px] font-bold tracking-[-0.03em] text-gold">“{p.nickname}”</div>}
          <dl className="mt-3 space-y-2.5 text-[13px]">
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-muted">성급</dt>
              <dd className="num text-[15px]">{"★".repeat(stars)}<span className="text-dim">{"★".repeat(3 - stars)}</span> <span className="text-[12px] text-muted">×{mult.toFixed(2)}</span></dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-muted">주포지션</dt>
              <dd className="font-semibold">{SLOT_KO[p.mainPosition]} <span className="num text-muted">{p.mainPosition}</span></dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-muted">부포지션</dt>
              <dd className="num text-right">{pitcher ? "—" : p.subPositions.length ? p.subPositions.join(" · ") : "없음"}</dd>
            </div>
            {slot && (
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">현재</dt>
                <dd className={fit === "none" ? "text-warn" : fit === "sub" ? "text-[#e6d36a]" : ""}>
                  {SLOT_KO[slot]} {fit === "main" || fit === "dh" ? "· 수비 100%" : fit === "sub" ? "· 수비 85%" : "· 수비 50%"}
                </dd>
              </div>
            )}
          </dl>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {p.traits.map((t) => (
              <span key={t} className="rounded-full bg-panel-3 px-2.5 py-1 text-[11.5px] font-semibold" title={getTrait(t).summary}>{getTrait(t).nameKo}</span>
            ))}
          </div>
        </div>
      </div>

      {p.description && <p className="mt-4 border-l-2 pl-3 text-[13px] leading-[1.6] text-fg/80" style={{ borderColor: COST_COLOR[p.cost] }}>{p.description}</p>}

      <h3 className="label-ko mb-2.5 mt-6 text-muted">능력치 {stars > 1 && <span className="ml-1 tracking-normal text-gold">★{stars} 적용</span>}</h3>
      <div className="space-y-2">
        {statKeys.map((k) => {
          const base = stats[k];
          const val = Math.round(base * mult);
          const posPenalty = (k === "fielding" || k === "arm") && fit && fit !== "main" && fit !== "dh" ? (fit === "sub" ? 0.85 : 0.5) : 1;
          const label = pitcher ? PITCH_STAT_LABEL[k as PitchStat] : BAT_STAT_LABEL[k as BatStat];
          return (
            <div key={k} className="grid grid-cols-[52px_1fr_44px] items-center gap-3">
              <span className="text-[12.5px] text-muted">{label[0]}</span>
              <span className="relative h-[6px] overflow-hidden rounded-full bg-white/8">
                <span className="absolute inset-y-0 left-0 rounded-full bg-white/25" style={{ width: `${Math.min(100, base)}%` }} />
                <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, val * posPenalty)}%`, background: val >= 80 ? "#f0c050" : team.primary }} />
              </span>
              <span className="num text-right text-[15px]">{Math.round(val * posPenalty)}</span>
            </div>
          );
        })}
      </div>

      <h3 className="label-ko mb-2.5 mt-6 text-muted">성장</h3>
      <div className="grid grid-cols-3 gap-1.5">
        {([1, 2, 3] as Stars[]).map((s) => (
          <div key={s} className={`rounded-[9px] px-3 py-2.5 ${s === stars ? "bg-panel-3 shadow-[inset_0_0_0_1px_rgba(240,192,80,0.5)]" : "bg-panel-2"}`}>
            <div className="num text-[13px] text-gold">{"★".repeat(s)}</div>
            <div className="mt-0.5 text-[12px] text-muted">능력치 ×{ECONOMY.starMultiplier[String(s)].toFixed(1)}</div>
            <div className="text-[11px] text-dim">{s === 1 ? "영입 시" : s === 2 ? "1성 3명" : "1성 9명"}</div>
          </div>
        ))}
      </div>

      <h3 className="label-ko mb-2.5 mt-6 text-muted">팀 케미스트리</h3>
      <div className="rounded-[10px] bg-panel-2 p-3.5">
        <div className="flex items-center gap-2">
          <TeamCrest teamId={p.teamId} size={20} />
          <span className="font-bold tracking-[-0.03em]">{team.chemName}</span>
          <span className="text-[12px] text-muted">{team.chemSummary}</span>
          <span className="num ml-auto text-[15px]" style={{ color: chem.activeIndex >= 0 ? team.primary : undefined }}>{chem.count}명</span>
        </div>
        <ul className="mt-2.5 space-y-1.5">
          {tiers.map((t, i) => (
            <li key={t.count} className={`flex gap-2.5 text-[12.5px] leading-snug ${i === chem.activeIndex ? "text-fg" : "text-dim"}`}>
              <span className="num w-5 shrink-0 text-[13px]" style={{ color: i === chem.activeIndex ? team.primary : undefined }}>{t.count}</span>
              <span>{t.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
