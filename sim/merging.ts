import type { GameEvent, GameState, PlayerInstance, Slot, Stars } from "./types";
import { LINEUP_SLOTS } from "./types";

export function fieldSlotOf(state: GameState, instanceId: string): Slot | null {
  for (const s of LINEUP_SLOTS) if (state.field[s] === instanceId) return s;
  return null;
}
export function benchIndexOf(state: GameState, instanceId: string): number {
  return state.bench.indexOf(instanceId);
}

/** Remove an instance from wherever it sits (field/bench/order) and from units. */
export function removeInstance(state: GameState, instanceId: string): void {
  const slot = fieldSlotOf(state, instanceId);
  if (slot) state.field[slot] = null;
  const bi = benchIndexOf(state, instanceId);
  if (bi >= 0) state.bench[bi] = null;
  state.order = state.order.filter((id) => id !== instanceId);
  state.units = state.units.filter((u) => u.instanceId !== instanceId);
}

/**
 * Merge 3 copies of (playerId, stars) into one with stars+1. Repeats for chains.
 * Survivor preference: the copy on the field (keeps slot + batting order), else lowest bench index.
 */
export function resolveMerges(state: GameState, playerId: string): GameEvent[] {
  const events: GameEvent[] = [];
  for (let stars = 1 as Stars; stars < 3; stars = (stars + 1) as Stars) {
    for (;;) {
      const copies = state.units.filter((u) => u.playerId === playerId && u.stars === stars);
      if (copies.length < 3) break;
      const rank = (u: PlayerInstance) => {
        if (fieldSlotOf(state, u.instanceId)) return -1;
        const bi = benchIndexOf(state, u.instanceId);
        return bi >= 0 ? bi : 99;
      };
      const chosen = [...copies].sort((a, b) => rank(a) - rank(b) || (a.instanceId < b.instanceId ? -1 : 1)).slice(0, 3);
      const survivor = chosen[0];
      for (const c of chosen.slice(1)) removeInstance(state, c.instanceId);
      survivor.stars = (stars + 1) as Stars;
      // a pending (unplaced) survivor goes to the first free bench slot
      if (!fieldSlotOf(state, survivor.instanceId) && benchIndexOf(state, survivor.instanceId) < 0) {
        const free = state.bench.indexOf(null);
        if (free >= 0) state.bench[free] = survivor.instanceId;
      }
      events.push({ t: "Merged", playerId, stars: survivor.stars, instanceId: survivor.instanceId });
    }
  }
  return events;
}
