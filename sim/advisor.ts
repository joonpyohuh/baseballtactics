/**
 * Analytic team evaluation + chemistry-aware lineup recommendation.
 * Uses the same outcome model as the engine (no RNG), so chemistry, traits, stars and
 * position fit are all priced in. Linear-weight run values are standard sabermetric approximations.
 */
import { getPlayer } from "./data";
import { buildSide, outcomeProbabilities, type LineupInput, type SideCtx } from "./match";
import { recommendLineup, recommendOrder, validateLineup } from "./lineup";
import type { Bases, FieldMap, Outcome, PitcherStats, PlayerInstance, TeamId } from "./types";
import { OUTCOMES } from "./types";

const RUN_VALUE: Record<Outcome, number> = { K: -0.27, GO: -0.25, FO: -0.25, BB: 0.31, E: 0.48, "1B": 0.47, "2B": 0.77, "3B": 1.04, HR: 1.4 };
const NEUTRAL_PITCHER: PitcherStats = { stuff: 58, control: 58, break: 58, stamina: 60, fielding: 50 };
const NEUTRAL_BATTER = { contact: 58, power: 58, eye: 58, speed: 58, fielding: 58, arm: 58 };
const EMPTY: Bases = [null, null, null];
const RISP: Bases = ["x", "y", null];

function pa(side: SideCtx, idx: number, risp: boolean, late: boolean) {
  const b = side.batters[idx];
  return outcomeProbabilities({
    batter: b.stats, batterMods: b.mods, pitcher: NEUTRAL_PITCHER, allow: [], defense: 58, comeback: 0,
    situation: { bases: risp ? RISP : EMPTY, outs: 1, inning: late ? 3 : 1, trailing: false },
  });
}

function value(prob: Record<Outcome, number>): number {
  return OUTCOMES.reduce((a, o) => a + prob[o] * RUN_VALUE[o], 0);
}

export interface Strength { offense: number; prevention: number; total: number }

/** Runs-above-average style score per 9 PA (offense) and per 9 PA allowed (prevention). */
export function teamStrength(input: LineupInput): Strength {
  const side = buildSide(input);
  let offense = 0;
  side.batters.forEach((_, i) => {
    // situation mix: most PAs are bases-empty, ~30% with RISP, 1/3 of PAs in the 3rd inning
    const v = 0.7 * value(pa(side, i, false, false)) + 0.3 * value(pa(side, i, true, false));
    const late = value(pa(side, i, false, true));
    offense += (2 / 3) * v + (1 / 3) * (0.7 * late + 0.3 * value(pa(side, i, true, true)));
  });
  const sp = side.special;
  offense *= 1; // keep linear
  offense += (sp.advance + sp.steal * 0.5 + sp.stretch * 2) / 100 * 0.35 + (sp.afterHR ? sp.afterHR.pct * sp.afterHR.batters / 100 * 0.08 : 0)
    + (sp.hitChain ? sp.hitChain.max / 100 * 0.3 : 0) + sp.comeback / 100 * 0.25;

  const defense = side.defenseRaw * (1 + side.defenseBonus / 100);
  const p = side.pitcher.stats;
  const pStats: PitcherStats = { ...p, stuff: p.stuff * (1 + (sp.kStack ? sp.kStack.max / 200 : 0)) };
  const allowed = 9 * value(outcomeProbabilities({
    batter: NEUTRAL_BATTER, batterMods: [], pitcher: pStats, allow: side.allow, defense, comeback: 0,
    situation: { bases: EMPTY, outs: 1, inning: 1, trailing: false },
  }));
  const prevention = -allowed + sp.fatigueReduce * 0.15;
  return { offense, prevention, total: offense + prevention };
}

/** Display rating ~ 0-100 for the UI. */
export function strengthRating(input: LineupInput): number {
  const s = teamStrength(input);
  return Math.max(1, Math.round(50 + s.total * 12));
}

/**
 * Try a plain greedy lineup plus one lineup biased toward each team that could form chemistry,
 * and keep the best by teamStrength. Deterministic.
 */
export function recommendBest(units: PlayerInstance[], current?: { field: FieldMap; order: string[] }): ReturnType<typeof recommendLineup> {
  const distinct = new Map<TeamId, Set<string>>();
  for (const u of units) {
    const t = getPlayer(u.playerId).teamId;
    if (!distinct.has(t)) distinct.set(t, new Set());
    distinct.get(t)!.add(u.playerId);
  }
  const candidates: (Map<string, number> | undefined)[] = [undefined];
  const teams = [...distinct.entries()].filter(([, s]) => s.size >= 2).map(([t]) => t).sort();
  for (const t of teams) for (const w of [6, 14, 30]) candidates.push(new Map([[t, w]]));
  // two-team blends (e.g. 6+4) for the two deepest teams
  const deep = [...distinct.entries()].sort((a, b) => b[1].size - a[1].size || (a[0] < b[0] ? -1 : 1)).slice(0, 2).map(([t]) => t);
  if (deep.length === 2) candidates.push(new Map([[deep[0], 14], [deep[1], 10]]));

  let best: ReturnType<typeof recommendLineup> | null = null;
  let bestScore = -Infinity;
  // the current lineup competes too, so "recommend" never makes the team worse
  if (current && validateLineup(units, current.field, current.order).length === 0) {
    best = { field: { ...current.field }, order: recommendOrder(units, current.field) };
    const keepOrder = teamStrength({ name: "x", units, field: current.field, order: current.order }).total;
    const reOrder = teamStrength({ name: "x", units, field: current.field, order: best.order }).total;
    if (keepOrder >= reOrder) best.order = [...current.order];
    bestScore = Math.max(keepOrder, reOrder);
  }
  for (const bias of candidates) {
    const r = recommendLineup(units, bias);
    if (Object.values(r.field).some((v) => !v) || r.order.length !== 9) continue;
    const score = teamStrength({ name: "x", units, field: r.field, order: r.order }).total;
    if (score > bestScore + 1e-9) { bestScore = score; best = r; }
  }
  return best ?? recommendLineup(units);
}
