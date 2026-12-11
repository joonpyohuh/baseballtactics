import { apply, createGame, PLAYERS, ECONOMY } from "@/sim";
import type { Command, GameState } from "@/sim";

export function run(state: GameState, ...cmds: Command[]): GameState {
  let s = state;
  for (const c of cmds) {
    const r = apply(s, c);
    if (r.error) throw new Error(`${c.t}: ${r.error}`);
    s = r.state;
  }
  return s;
}

export function fresh(seed = 1): GameState {
  return createGame(seed);
}

/** Total copies of a player in existence: pool + shop + owned (by star weight). */
export function totalCopies(s: GameState, playerId: string): number {
  const owned = s.units.filter((u) => u.playerId === playerId).reduce((a, u) => a + (u.stars === 1 ? 1 : u.stars === 2 ? 3 : 9), 0);
  const shop = s.shop.slots.filter((x) => x === playerId).length;
  return (s.pool[playerId] ?? 0) + shop + owned;
}

export function poolSizeOf(playerId: string): number {
  const p = PLAYERS.find((x) => x.id === playerId)!;
  return ECONOMY.poolSize[String(p.cost)];
}

export const cost1Batter = (pos: string) => PLAYERS.find((p) => p.cost === 1 && p.mainPosition === pos)!;
