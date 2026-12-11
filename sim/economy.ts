import { ECONOMY } from "./data";
import type { Cost, IncomeBreakdown, Stars } from "./types";

export function stageOf(matchIndex: number): number {
  return Math.floor(matchIndex / ECONOMY.roundsPerStage) + 1;
}
export function roundOf(matchIndex: number): number {
  return (matchIndex % ECONOMY.roundsPerStage) + 1;
}
export function totalMatches(): number {
  return ECONOMY.stages * ECONOMY.roundsPerStage;
}

/** matchesPlayed counts the match that just finished (1 for the first match). */
export function baseIncome(matchesPlayed: number): number {
  const table = ECONOMY.baseIncome;
  return table[Math.min(Math.max(matchesPlayed, 1), table.length) - 1];
}

export function interest(goldAtStart: number): number {
  return Math.min(ECONOMY.interestMax, Math.floor(Math.max(0, goldAtStart) / ECONOMY.interestPer));
}

export function streakBonus(streak: number): number {
  const n = Math.abs(streak);
  let gold = 0;
  for (const s of ECONOMY.streakBonus) if (n >= s.min) gold = s.gold;
  return gold;
}

export function nextStreak(prev: number, outcome: "W" | "L" | "D"): number {
  if (outcome === "D") return 0;
  if (outcome === "W") return prev > 0 ? prev + 1 : 1;
  return prev < 0 ? prev - 1 : -1;
}

export function income(matchesPlayed: number, goldAtStart: number, outcome: "W" | "L" | "D", streakAfter: number): IncomeBreakdown {
  const base = baseIncome(matchesPlayed);
  const win = outcome === "W" ? ECONOMY.winBonus : 0;
  const intr = interest(goldAtStart);
  const streak = streakBonus(streakAfter);
  return { base, win, interest: intr, streak, total: base + win + intr + streak };
}

export function damage(stage: number, runDiff: number): number {
  const d = ECONOMY.damage;
  return stage * d.perStage + Math.min(Math.abs(runDiff), d.maxRunDiff) * d.perRun;
}

export function xpToNext(level: number): number | null {
  if (level >= ECONOMY.maxLevel) return null;
  return ECONOMY.xpToNext[String(level)] ?? null;
}

/** Adds xp with carry-over; returns new level/xp and levels gained. */
export function addXp(level: number, xp: number, gain: number): { level: number; xp: number; gained: number } {
  let l = level;
  let x = xp + gain;
  let gained = 0;
  for (;;) {
    const need = xpToNext(l);
    if (need === null) { x = 0; break; }
    if (x < need) break;
    x -= need;
    l++;
    gained++;
  }
  return { level: l, xp: x, gained };
}

export function sellValue(cost: Cost, stars: Stars): number {
  return cost * ECONOMY.sellMultiplier[String(stars)];
}

export function copiesOf(stars: Stars): number {
  return stars === 1 ? 1 : stars === 2 ? 3 : 9;
}

export function shopOdds(level: number): number[] {
  return ECONOMY.shopOdds[String(Math.max(1, Math.min(ECONOMY.maxLevel, level)))];
}
