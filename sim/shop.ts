import { ECONOMY, PLAYERS, getPlayer, playersByCost } from "./data";
import { shopOdds } from "./economy";
import type { Rng } from "./rng";
import type { Cost, GameState } from "./types";

export function initialPool(): Record<string, number> {
  const pool: Record<string, number> = {};
  for (const p of PLAYERS) pool[p.id] = ECONOMY.poolSize[String(p.cost)];
  return pool;
}

export function remainingByCost(pool: Record<string, number>, cost: Cost): number {
  return playersByCost(cost).reduce((a, p) => a + (pool[p.id] ?? 0), 0);
}

/** Draw one player id from the pool for the given level. Removes it from the pool (reservation). */
export function drawOne(rng: Rng, pool: Record<string, number>, level: number): string | null {
  const odds = shopOdds(level);
  const costs: Cost[] = [1, 2, 3, 4, 5];
  // exclude exhausted costs; weighted() renormalises implicitly
  const weights = costs.map((c, i) => (remainingByCost(pool, c) > 0 ? odds[i] : 0));
  const ci = rng.weighted(weights);
  if (ci < 0) return null;
  const candidates = playersByCost(costs[ci]);
  const pi = rng.weighted(candidates.map((p) => pool[p.id] ?? 0));
  if (pi < 0) return null;
  const id = candidates[pi].id;
  pool[id]--;
  return id;
}

/** Return unsold shop cards to the pool and empty the shop. */
export function releaseShop(state: GameState): void {
  for (const id of state.shop.slots) if (id) state.pool[id] = (state.pool[id] ?? 0) + 1;
  state.shop.slots = new Array(ECONOMY.shopSize).fill(null);
}

export function fillShop(state: GameState, rng: Rng): void {
  releaseShop(state);
  state.shop.slots = Array.from({ length: ECONOMY.shopSize }, () => drawOne(rng, state.pool, state.level));
}

export function shopCost(id: string): Cost {
  return getPlayer(id).cost;
}
