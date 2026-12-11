"use client";
import { ArrowRight, Heart } from "lucide-react";
import { getPlayer, totalMatches } from "@/sim";
import type { PlateEvent } from "@/sim";
import { useGame } from "@/store/gameStore";
import { Button, Coin } from "@/components/ui/Button";
import { Uniform, StarRow } from "./PlayerCard";

export function ResultScreen() {
  const game = useGame((s) => s.game)!;
  const dispatch = useGame((s) => s.dispatch);
  const sum = game.lastSummary!;
  const r = game.match!.result;
  const units = new Map([...game.units, ...game.opponent.units].map((u) => [u.instanceId, u]));
  const name = (id: string) => (units.get(id) ? getPlayer(units.get(id)!.playerId).name : "—");
  const mvp = r.mvp ? units.get(r.mvp) : undefined;
  const mvpBat = r.batting.find((b) => b.instanceId === r.mvp);
  const mvpPit = r.pitching.find((p) => p.instanceId === r.mvp);
  const myTop = r.batting.filter((b) => b.side === "home").sort((a, b) => b.h * 2 + b.hr * 3 + b.rbi - (a.h * 2 + a.hr * 3 + a.rbi)).slice(0, 3);
  const myPitcher = r.pitching.find((p) => p.side === "home")!;
  const highlights = r.events.filter((e): e is PlateEvent => e.t === "PA" && (e.result === "HR" || !!e.walkoff || e.runsScored >= 2)).slice(0, 5);
  const procCount = r.events.filter((e) => e.t === "PA" && e.half === "BOTTOM" && e.procs.length).length;
  const tone = sum.outcome === "W" ? "text-gold" : sum.outcome === "L" ? "text-[#ff6b77]" : "text-fg";
  const last = game.matchIndex >= totalMatches() - 1;
  const ended = game.hp <= 0 || last;

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="result">
      <div className="scroll-y min-h-0 flex-1 px-4" style={{ paddingTop: "calc(var(--safe-top) + 20px)" }}>
        <div className="flex items-baseline gap-2 text-muted"><span className="label">Stage {sum.stage}-{sum.round}</span><span className="label-ko">vs {sum.opponentName}</span></div>
        <div className="mt-2 flex items-end justify-between">
          <h1 className={`num text-[56px] leading-[0.9] ${tone}`}>{sum.outcome === "W" ? "VICTORY" : sum.outcome === "L" ? "DEFEAT" : "DRAW"}</h1>
          <div className="num text-[34px] leading-none text-fg/90">{sum.awayScore}<span className="mx-1.5 text-dim">:</span>{sum.homeScore}</div>
        </div>
        {r.walkoff && <div className="mt-1 text-[13px] font-bold text-gold">끝내기 승리</div>}

        {/* linescore */}
        <table className="mt-5 w-full text-center">
          <thead><tr className="text-[11px] text-muted"><th className="pb-1.5 text-left font-medium">팀</th>{[1, 2, 3].map((i) => <th key={i} className="pb-1.5 font-medium">{i}</th>)}<th className="pb-1.5 font-medium">R</th><th className="pb-1.5 font-medium">H</th></tr></thead>
          <tbody className="num text-[16px]">
            {(["away", "home"] as const).map((side) => (
              <tr key={side} className="border-t border-line">
                <td className="max-w-[120px] truncate py-2 text-left font-[family-name:var(--font-sans)] text-[13px] font-semibold not-italic">{side === "away" ? sum.opponentName : "MY TEAM"}</td>
                {[0, 1, 2].map((i) => <td key={i}>{side === "away" ? r.linescore.away[i] ?? "-" : r.linescore.home[i] === null ? "X" : r.linescore.home[i] ?? "-"}</td>)}
                <td className="text-fg">{side === "away" ? r.awayScore : r.homeScore}</td>
                <td className="text-muted">{r.batting.filter((b) => b.side === side).reduce((a, b) => a + b.h, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* MVP */}
        {mvp && (
          <div className="mt-5 flex items-center gap-3 rounded-[12px] bg-panel-2 p-3 shadow-[inset_0_0_0_1px_rgba(240,192,80,0.35)]">
            <Uniform teamId={getPlayer(mvp.playerId).teamId} cost={getPlayer(mvp.playerId).cost} className="h-14 w-16 object-contain" />
            <div className="min-w-0 flex-1">
              <div className="label text-gold">MVP</div>
              <div className="mt-1 flex items-center gap-1.5 text-[17px] font-bold tracking-[-0.03em]">{name(mvp.instanceId)} <StarRow stars={mvp.stars} size={11} /></div>
              <div className="num text-[13px] text-muted">
                {mvpBat ? `${mvpBat.h}/${mvpBat.ab} · ${mvpBat.hr}HR · ${mvpBat.rbi}타점${mvpBat.sb ? ` · ${mvpBat.sb}도루` : ""}` : mvpPit ? `${Math.floor(mvpPit.outs / 3)}.${mvpPit.outs % 3}이닝 · ${mvpPit.k}K · ${mvpPit.r}실점` : ""}
              </div>
            </div>
          </div>
        )}

        {/* my key performers */}
        <h3 className="label-ko mb-2 mt-5 text-muted">주요 선수 성적</h3>
        <ul className="divide-y divide-line rounded-[12px] bg-panel-2 px-3">
          {myTop.map((b) => (
            <li key={b.instanceId} className="flex items-center justify-between py-2.5 text-[13.5px]">
              <span className="font-semibold">{name(b.instanceId)}</span>
              <span className="num text-[14px] text-fg/85">{b.h}/{b.ab}{b.hr ? ` · ${b.hr}HR` : ""}{b.rbi ? ` · ${b.rbi}타점` : ""}{b.bb ? ` · ${b.bb}BB` : ""}</span>
            </li>
          ))}
          <li className="flex items-center justify-between py-2.5 text-[13.5px]">
            <span className="font-semibold">{name(myPitcher.instanceId)} <span className="text-[11.5px] font-normal text-muted">투수</span></span>
            <span className="num text-[14px] text-fg/85">{Math.floor(myPitcher.outs / 3)}.{myPitcher.outs % 3}IP · {myPitcher.k}K · {myPitcher.r}R · {myPitcher.pitches}구</span>
          </li>
        </ul>

        {highlights.length > 0 && (
          <>
            <h3 className="label-ko mb-2 mt-5 text-muted">주요 장면</h3>
            <ul className="space-y-1.5 text-[13px]">
              {highlights.map((e) => (
                <li key={e.id} className="flex gap-2.5"><span className="num w-11 shrink-0 text-muted">{e.inning}회{e.half === "TOP" ? "초" : "말"}</span><span className={e.half === "BOTTOM" ? "text-fg" : "text-fg/60"}>{e.description}</span></li>
              ))}
            </ul>
          </>
        )}
        {procCount > 0 && <p className="mt-3 text-[12px] text-muted">내 팀 케미스트리 고유 효과가 <span className="num text-fg">{procCount}</span>개 타석에서 발동했습니다.</p>}

        {/* rewards */}
        <h3 className="label-ko mb-2 mt-6 text-muted">라운드 보상</h3>
        <div className="rounded-[12px] bg-panel-2 px-3.5 py-1">
          {[
            ["기본 수입", sum.income.base],
            ["승리 보너스", sum.income.win],
            ["이자", sum.income.interest],
            [sum.streakAfter > 0 ? `연승 보너스 · ${sum.streakAfter}연승` : sum.streakAfter < 0 ? `연패 보너스 · ${-sum.streakAfter}연패` : "연속 기록 없음", sum.income.streak],
          ].map(([k, v]) => (
            <div key={k as string} className="flex items-center justify-between border-b border-line py-2 text-[13.5px] last:border-0">
              <span className="text-muted">{k}</span><span className={`num text-[15px] ${(v as number) > 0 ? "text-fg" : "text-dim"}`}>+{v}</span>
            </div>
          ))}
          <div className="flex items-center justify-between py-2.5">
            <span className="font-semibold">합계</span>
            <span className="flex items-center gap-1"><Coin size={14} /><span className="num text-[20px] text-gold" data-testid="income-total">+{sum.income.total}</span></span>
          </div>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2 pb-6">
          <div className="rounded-[10px] bg-panel-2 px-3 py-2.5">
            <div className="label text-[9px] text-muted">HP</div>
            <div className="mt-1 flex items-center gap-1"><Heart size={13} className="fill-accent text-accent" /><span className="num text-[18px]">{sum.hpAfter}</span>{sum.damage > 0 && <span className="num text-[13px] text-[#ff6b77]">-{sum.damage}</span>}</div>
          </div>
          <div className="rounded-[10px] bg-panel-2 px-3 py-2.5">
            <div className="label text-[9px] text-muted">XP</div>
            <div className="num mt-1 text-[18px]">+{sum.xpGained}</div>
          </div>
          <div className="rounded-[10px] bg-panel-2 px-3 py-2.5">
            <div className="label text-[9px] text-muted">Record</div>
            <div className="num mt-1 text-[18px]">{game.record.w}-{game.record.l}-{game.record.d}</div>
          </div>
        </div>
      </div>
      <div className="border-t border-line px-3 pt-2" style={{ paddingBottom: "calc(var(--safe-bottom) + 8px)" }}>
        <Button tone="primary" className="h-[52px] w-full text-[16px]" onClick={() => dispatch({ t: "NextRound" })} data-testid="next-round">
          {ended ? "시즌 결과 보기" : "다음 라운드"} <ArrowRight size={17} />
        </Button>
      </div>
    </div>
  );
}
