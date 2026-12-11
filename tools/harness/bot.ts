/** Greedy bot for economy/balance runs. Produces Commands only. */
import { apply, getPlayer, battingValue, pitchingValue, scaledStats, computeChemistry, stageOf, ECONOMY, isPitcher } from "../../sim";
import type { BatterStats, Command, GameState, PitcherStats, TeamId } from "../../sim";
import type { Rng } from "../../sim/rng";

const TARGET_LEVEL = [0, 4, 6, 7, 8, 9];

function unitValue(s: GameState, id: string): number {
  const u = s.units.find((x) => x.instanceId === id)!;
  const d = getPlayer(u.playerId);
  const st = scaledStats(u);
  return isPitcher(d) ? pitchingValue(st as PitcherStats) : battingValue(st as BatterStats);
}

function focusTeam(s: GameState): TeamId {
  const counts = new Map<TeamId, number>();
  for (const u of s.units) {
    const t = getPlayer(u.playerId).teamId;
    counts.set(t, (counts.get(t) ?? 0) + 1 + getPlayer(u.playerId).cost * 0.3);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
}

export function botTurn(start: GameState, rng: Rng, strategy: "greedy" | "chem" = "greedy"): Command[] {
  const out: Command[] = [];
  let s = start;
  const run = (c: Command) => {
    const r = apply(s, c);
    if (!r.error) { s = r.state; out.push(c); return true; }
    return false;
  };
  const stage = stageOf(s.matchIndex);
  const reserve = stage >= 2 ? 10 : 0;

  for (let loop = 0; loop < 12; loop++) {
    const focus = focusTeam(s);
    let bought = false;
    s.shop.slots.forEach((id, i) => {
      if (!id) return;
      const d = getPlayer(id);
      const owned = s.units.some((u) => u.playerId === id);
      const want = strategy === "chem" ? owned || d.teamId === focus || (d.cost >= 3 && s.gold - d.cost >= reserve) : owned || d.teamId === focus || d.cost >= 3;
      if (want && s.gold - d.cost >= Math.min(reserve, s.gold - d.cost)) {
        if (!s.bench.includes(null)) {
          // make room: sell weakest bench unit not in focus team
          const bench = s.bench.filter((x): x is string => !!x).filter((x) => getPlayer(s.units.find((u) => u.instanceId === x)!.playerId).teamId !== focus);
          if (bench.length) {
            bench.sort((a, b) => unitValue(s, a) - unitValue(s, b));
            run({ t: "Sell", instanceId: bench[0] });
          }
        }
        if (run({ t: "Buy", shopSlot: i })) bought = true;
      }
    });
    if (s.level < TARGET_LEVEL[stage] && s.gold >= ECONOMY.xpCost + reserve) { run({ t: "BuyXp" }); continue; }
    if (!bought && s.gold >= 30 + rng.int(10)) { run({ t: "Reroll" }); continue; }
    if (!bought) break;
  }
  run({ t: "AutoLineup" });
  // keep chemistry bias light: nothing else
  void computeChemistry;
  return out;
}
