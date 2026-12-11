"use client";
import { computeChemistry, getChemistry, getPlayer, getTeam, strengthRating } from "@/sim";
import { useGame } from "@/store/gameStore";
import { TeamCrest, StarRow, Uniform } from "./PlayerCard";

/** Extra panels on wide screens only (same state, same engine). Hidden below 1180px. */
export function DesktopAside({ side }: { side: "left" | "right" }) {
  const game = useGame((s) => s.game)!;
  if (side === "left") {
    const chem = computeChemistry(game.units, game.field).filter((c) => c.count > 0).sort((a, b) => b.activeIndex - a.activeIndex || b.count - a.count);
    return (
      <aside className="scroll-y sticky top-0 hidden h-[100dvh] w-[300px] shrink-0 py-6 min-[1180px]:block">
        <div className="label mb-3 text-muted">Team Chemistry</div>
        <div className="space-y-2">
          {chem.map((c) => {
            const t = getTeam(c.teamId);
            return (
              <div key={c.teamId} className="rounded-[12px] bg-panel p-3 hairline" style={c.activeIndex >= 0 ? { boxShadow: `inset 0 0 0 1px ${t.primary}55` } : undefined}>
                <div className="flex items-center gap-2"><TeamCrest teamId={c.teamId} size={18} /><span className="font-bold tracking-[-0.03em]">{t.chemName}</span><span className="num ml-auto" style={{ color: c.activeIndex >= 0 ? t.primary : "#6b768e" }}>{c.count}/{c.nextTier?.count ?? 10}</span></div>
                <ul className="mt-2 space-y-1">
                  {getChemistry(c.teamId).tiers.map((tier, i) => (
                    <li key={tier.count} className={`flex gap-2 text-[12px] ${i === c.activeIndex ? "text-fg" : "text-dim"}`}><span className="num w-4" style={{ color: i <= c.activeIndex ? t.primary : undefined }}>{tier.count}</span>{tier.label}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </aside>
    );
  }
  const opp = game.opponent;
  return (
    <aside className="scroll-y sticky top-0 hidden h-[100dvh] w-[300px] shrink-0 py-6 min-[1180px]:block">
      <div className="label mb-3 text-muted">Next Opponent</div>
      <div className="rounded-[12px] bg-panel p-3 hairline">
        <div className="font-bold tracking-[-0.03em]">{opp.name}</div>
        <div className="text-[12px] text-muted">{opp.archetypeLabel} · 전력 <span className="num">{strengthRating(opp)}</span></div>
        <ul className="mt-2 divide-y divide-line">
          {[...opp.order, opp.field.P!].map((id) => {
            const u = opp.units.find((x) => x.instanceId === id)!;
            const p = getPlayer(u.playerId);
            return <li key={id} className="flex items-center gap-2 py-1.5 text-[12.5px]"><Uniform teamId={p.teamId} cost={p.cost} className="h-6 w-7 object-contain" />{p.name}<StarRow stars={u.stars} size={8} /><span className="num ml-auto text-muted">{p.mainPosition}</span></li>;
          })}
        </ul>
      </div>
      <div className="label mb-3 mt-6 text-muted">Season Log</div>
      <ul className="space-y-1">
        {[...game.history].reverse().slice(0, 12).map((h) => (
          <li key={h.matchIndex} className="flex items-center gap-2 rounded-[8px] bg-panel px-3 py-2 text-[12.5px] hairline">
            <span className="num w-8 text-muted">{h.stage}-{h.round}</span>
            <span className={`num w-4 ${h.outcome === "W" ? "text-gold" : h.outcome === "L" ? "text-[#ff6b77]" : ""}`}>{h.outcome}</span>
            <span className="truncate">{h.opponentName}</span>
            <span className="num ml-auto">{h.awayScore}:{h.homeScore}</span>
          </li>
        ))}
        {game.history.length === 0 && <li className="text-[12px] text-dim">아직 경기 기록이 없습니다</li>}
      </ul>
    </aside>
  );
}
