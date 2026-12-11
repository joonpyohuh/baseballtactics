import { ECONOMY, MATCH, getPlayer, isPitcher } from "./data";
import type {
  BatterStats, FieldMap, FieldPos, PitcherStats, PlayerDefinition, PlayerInstance, Slot, Stars,
} from "./types";
import { LINEUP_SLOTS } from "./types";

export function emptyField(): FieldMap {
  return { P: null, C: null, "1B": null, "2B": null, "3B": null, SS: null, LF: null, CF: null, RF: null, DH: null };
}

export type FitLevel = "main" | "sub" | "none" | "dh" | "invalid";

/** Position fit for a player definition at a lineup slot. */
export function fitLevel(def: PlayerDefinition, slot: Slot): FitLevel {
  const pitcher = isPitcher(def);
  if (slot === "P") return pitcher ? "main" : "invalid";
  if (pitcher) return "invalid";
  if (slot === "DH") return "dh";
  if (def.mainPosition === slot) return "main";
  if (def.subPositions.includes(slot as FieldPos)) return "sub";
  return "none";
}

export function fitMultiplier(level: FitLevel): number {
  if (level === "main" || level === "dh") return MATCH.positionFit.main;
  if (level === "sub") return MATCH.positionFit.sub;
  if (level === "none") return MATCH.positionFit.none;
  return 0;
}

export function starMultiplier(stars: Stars): number {
  return ECONOMY.starMultiplier[String(stars)];
}

/** Base stats scaled by stars (no chemistry, no position). */
export function scaledStats(inst: PlayerInstance): BatterStats | PitcherStats {
  const def = getPlayer(inst.playerId);
  const m = starMultiplier(inst.stars);
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(def.stats)) out[k] = Math.round(v * m);
  return out as unknown as BatterStats | PitcherStats;
}

export interface LineupIssue {
  slot: Slot | "ORDER";
  message: string;
}

export function validateLineup(units: PlayerInstance[], field: FieldMap, order: string[]): LineupIssue[] {
  const issues: LineupIssue[] = [];
  const byId = new Map(units.map((u) => [u.instanceId, u]));
  const seenPlayers = new Set<string>();
  for (const slot of LINEUP_SLOTS) {
    const id = field[slot];
    if (!id) {
      issues.push({ slot, message: `${slot} 자리가 비어 있습니다` });
      continue;
    }
    const inst = byId.get(id);
    if (!inst) {
      issues.push({ slot, message: `${slot}: 알 수 없는 선수` });
      continue;
    }
    const def = getPlayer(inst.playerId);
    if (fitLevel(def, slot) === "invalid") {
      issues.push({ slot, message: slot === "P" ? "투수 자리에는 투수만 설 수 있습니다" : `${slot}: 투수는 야수로 나설 수 없습니다` });
    }
    if (seenPlayers.has(inst.playerId)) issues.push({ slot, message: `${def.name} 선수가 중복 배치되었습니다` });
    seenPlayers.add(inst.playerId);
  }
  const batters = LINEUP_SLOTS.filter((s) => s !== "P").map((s) => field[s]).filter((x): x is string => !!x);
  const orderSet = new Set(order);
  if (batters.length === 9 && (order.length !== 9 || batters.some((b) => !orderSet.has(b)))) {
    issues.push({ slot: "ORDER", message: "타순이 라인업과 일치하지 않습니다" });
  }
  return issues;
}

/** Rebuild batting order so it contains exactly the 9 current batters, keeping existing relative order. */
export function syncOrder(field: FieldMap, order: string[]): string[] {
  const batters = LINEUP_SLOTS.filter((s) => s !== "P").map((s) => field[s]).filter((x): x is string => !!x);
  const set = new Set(batters);
  const kept = order.filter((id) => set.has(id));
  const keptSet = new Set(kept);
  for (const b of batters) if (!keptSet.has(b)) kept.push(b);
  return kept;
}

// ---------- Valuation (used by auto-lineup, AI and power estimate) ----------

export function battingValue(s: BatterStats): number {
  return s.contact * 0.34 + s.power * 0.3 + s.eye * 0.18 + s.speed * 0.1 + s.fielding * 0.04 + s.arm * 0.04;
}
export function pitchingValue(s: PitcherStats): number {
  return s.stuff * 0.38 + s.control * 0.27 + s.break * 0.25 + s.stamina * 0.1;
}
function fieldingValue(s: BatterStats): number {
  return s.fielding * 0.7 + s.arm * 0.3;
}

const SLOT_PRIORITY: Slot[] = ["C", "SS", "2B", "CF", "3B", "RF", "LF", "1B", "DH"];
const DEF_WEIGHT: Record<Slot, number> = { P: 0, C: 0.45, SS: 0.45, "2B": 0.38, CF: 0.38, "3B": 0.32, RF: 0.28, LF: 0.24, "1B": 0.18, DH: 0 };

/**
 * Greedy recommended lineup from a set of owned units.
 * Deterministic: ties broken by instanceId.
 */
export function recommendLineup(units: PlayerInstance[], teamBias?: Map<string, number>): { field: FieldMap; order: string[] } {
  const field = emptyField();
  const used = new Set<string>(); // playerIds
  const sorted = [...units].sort((a, b) => (a.instanceId < b.instanceId ? -1 : 1));
  const bias = (inst: PlayerInstance) => teamBias?.get(getPlayer(inst.playerId).teamId) ?? 0;

  const pitchers = sorted.filter((u) => isPitcher(getPlayer(u.playerId)));
  let bestP: PlayerInstance | null = null;
  let bestPV = -Infinity;
  for (const p of pitchers) {
    const v = pitchingValue(scaledStats(p) as PitcherStats) + bias(p);
    if (v > bestPV) { bestPV = v; bestP = p; }
  }
  if (bestP) { field.P = bestP.instanceId; used.add(bestP.playerId); }

  const hitters = sorted.filter((u) => !isPitcher(getPlayer(u.playerId)));
  // Assign scarce defensive slots first. Score = batting + weighted defence * fit.
  for (const slot of SLOT_PRIORITY) {
    let best: PlayerInstance | null = null;
    let bestV = -Infinity;
    for (const h of hitters) {
      if (used.has(h.playerId)) continue;
      const def = getPlayer(h.playerId);
      const st = scaledStats(h) as BatterStats;
      const fit = fitMultiplier(fitLevel(def, slot));
      const v = battingValue(st) + DEF_WEIGHT[slot] * fieldingValue(st) * fit - (fit < 0.6 && slot !== "DH" ? 12 : 0) + bias(h);
      if (v > bestV) { bestV = v; best = h; }
    }
    if (best) { field[slot] = best.instanceId; used.add(best.playerId); }
  }
  return { field, order: recommendOrder(units, field) };
}

/** Classic order heuristic: OBP at 1-2, best bats at 3-4-5. */
export function recommendOrder(units: PlayerInstance[], field: FieldMap): string[] {
  const byId = new Map(units.map((u) => [u.instanceId, u]));
  const batters = LINEUP_SLOTS.filter((s) => s !== "P").map((s) => field[s]).filter((x): x is string => !!x);
  const info = batters.map((id) => {
    const st = scaledStats(byId.get(id)!) as BatterStats;
    return { id, obp: st.contact * 0.5 + st.eye * 0.35 + st.speed * 0.15, pow: st.power, val: battingValue(st) };
  });
  const take = (arr: typeof info, key: "obp" | "pow" | "val") => {
    arr.sort((a, b) => b[key] - a[key] || (a.id < b.id ? -1 : 1));
    return arr.shift();
  };
  const pool = [...info];
  const order: (string | undefined)[] = new Array(9);
  order[3] = take(pool, "pow")?.id; // cleanup
  order[2] = take(pool, "val")?.id;
  order[0] = take(pool, "obp")?.id;
  order[4] = take(pool, "pow")?.id;
  order[1] = take(pool, "obp")?.id;
  for (let i = 5; i < 9; i++) order[i] = take(pool, "val")?.id;
  return order.filter((x): x is string => !!x);
}
