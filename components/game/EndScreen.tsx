"use client";
import { computeChemistry, getPlayer, getTeam, stageOf, roundOf, LINEUP_SLOTS } from "@/sim";
import { useGame } from "@/store/gameStore";
import { Button } from "@/components/ui/Button";
import { PlayerCard, TeamCrest, Uniform, StarRow } from "./PlayerCard";

export function EndScreen() {
  const game = useGame((s) => s.game)!;
  const openSheet = useGame((s) => s.openSheet);
  const toMenu = useGame((s) => s.toMenu);
  const victory = game.phase === "VICTORY";
  const chem = computeChemistry(game.units, game.field).filter((c) => c.activeTier);
  const fieldUnits = LINEUP_SLOTS.map((s) => game.field[s]).filter(Boolean).map((id) => game.units.find((u) => u.instanceId === id)!);
  const pool = game.units.length ? game.units : [];
  const bestStar = [...pool].sort((a, b) => b.stars - a.stars || getPlayer(b.playerId).cost - getPlayer(a.playerId).cost)[0];
  const bestCost = [...pool].sort((a, b) => getPlayer(b.playerId).cost - getPlayer(a.playerId).cost || b.stars - a.stars)[0];
  const reached = `${stageOf(game.matchIndex)}-${roundOf(game.matchIndex)}`;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col" data-testid="end">
      {victory && <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(70%_60%_at_50%_0%,rgba(240,192,80,0.28),transparent_70%)]" />}
      <div className="scroll-y relative min-h-0 flex-1 px-4" style={{ paddingTop: "calc(var(--safe-top) + 28px)" }}>
        <div className="label text-muted">{victory ? "Season Champion" : game.hp <= 0 ? "Season Over" : "Season Complete"}</div>
        <h1 className={`num mt-2 text-[60px] leading-[0.88] ${victory ? "text-gold" : "text-fg"}`}>{victory ? "CHAMPION" : "GAME OVER"}</h1>
        <p className="mt-3 text-[14px] leading-relaxed text-fg/80">
          {victory ? "25경기를 버티고 마지막 경기까지 잡아냈습니다. 당신의 왕조가 시작됩니다." : game.hp <= 0 ? `스테이지 ${reached}에서 체력이 바닥났습니다. 다른 케미스트리로 다시 도전해 보세요.` : "마지막 경기를 놓쳤습니다. 우승까지 한 걸음이었습니다."}
        </p>

        {victory && bestCost && (
          <div className="mx-auto mt-6 flex w-[62%] max-w-[230px] justify-center">
            <div className="w-full"><PlayerCard playerId={bestCost.playerId} stars={bestCost.stars} variant="detail" reveal /></div>
          </div>
        )}

        <div className="mt-6 grid grid-cols-3 gap-2">
          {[
            ["도달", reached],
            ["전적", `${game.record.w}-${game.record.l}-${game.record.d}`],
            ["홈런", `${game.totalHomeRuns}`],
            ["최종 HP", `${game.hp}`],
            ["레벨", `${game.level}`],
            ["승률", `${(() => { const n = game.record.w + game.record.l + game.record.d; return n ? Math.round((game.record.w / n) * 100) : 0; })()}%`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-[10px] bg-panel-2 px-3 py-2.5">
              <div className="text-[11px] text-muted">{k}</div>
              <div className="num mt-0.5 text-[20px]">{v}</div>
            </div>
          ))}
        </div>

        <h3 className="label-ko mb-2 mt-6 text-muted">최종 케미스트리</h3>
        <div className="flex flex-wrap gap-1.5">
          {chem.length === 0 && <span className="text-[12.5px] text-dim">없음</span>}
          {chem.map((c) => (
            <span key={c.teamId} className="flex items-center gap-1.5 rounded-full bg-panel-2 py-1 pl-1.5 pr-2.5 text-[12.5px] font-semibold"><TeamCrest teamId={c.teamId} size={16} />{getTeam(c.teamId).chemName}<span className="num" style={{ color: getTeam(c.teamId).primary }}>{c.count}</span></span>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-2">
          {[["최고 성급", bestStar], ["최고 코스트", bestCost]].map(([k, u]) => u && typeof u !== "string" ? (
            <div key={k as string} className="flex items-center gap-2 rounded-[10px] bg-panel-2 p-2.5">
              <Uniform teamId={getPlayer(u.playerId).teamId} cost={getPlayer(u.playerId).cost} className="h-10 w-11 object-contain" />
              <div className="min-w-0 leading-tight"><div className="text-[11px] text-muted">{k as string}</div><div className="truncate text-[13px] font-semibold">{getPlayer(u.playerId).name}</div><StarRow stars={u.stars} size={9} /></div>
            </div>
          ) : null)}
        </div>

        <h3 className="label-ko mb-2 mt-6 text-muted">최종 라인업</h3>
        <div className="grid grid-cols-5 gap-x-1.5 gap-y-3 pb-6">
          {fieldUnits.map((u) => {
            const p = getPlayer(u.playerId);
            return (
              <div key={u.instanceId} className="flex flex-col items-center">
                <Uniform teamId={p.teamId} cost={p.cost} className="h-10 w-12 object-contain" />
                <span className="mt-0.5 w-full truncate text-center text-[11px] font-semibold">{p.name}</span>
                <StarRow stars={u.stars} size={8} />
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex gap-2 border-t border-line px-3 pt-2" style={{ paddingBottom: "calc(var(--safe-bottom) + 8px)" }}>
        <Button tone="ghost" className="h-[52px] flex-1" onClick={toMenu}>메인 메뉴</Button>
        <Button tone="primary" className="h-[52px] flex-[2] text-[16px]" onClick={() => openSheet({ kind: "confirmNew" })} data-testid="retry">다시 도전하기</Button>
      </div>
    </div>
  );
}
