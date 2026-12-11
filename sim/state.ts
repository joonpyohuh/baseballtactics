import { DATA_VERSION, ECONOMY, PLAYERS } from "./data";
import { emptyField, recommendOrder } from "./lineup";
import { generateOpponent } from "./opponent";
import { deriveSeed, Rng, stream } from "./rng";
import { fillShop, initialPool } from "./shop";
import type { FieldPos, GameState, PlayerDefinition, PlayerInstance, Slot, TeamId } from "./types";

export const STATE_VERSION = 1;

/** New season. Starting roster: 10 one-cost players forming a valid lineup, biased to 2 teams for early chemistry. */
export function createGame(seed: number): GameState {
  const pool = initialPool();
  const rng = new Rng(deriveSeed(seed, "init"));
  const teams = [...new Set(PLAYERS.map((p) => p.teamId))].sort();
  const favored = new Set<TeamId>(rng.shuffle([...teams]).slice(0, 2));
  const used = new Set<string>();
  const units: PlayerInstance[] = [];
  const field = emptyField();
  const cost1 = PLAYERS.filter((p) => p.cost === 1).sort((a, b) => (a.id < b.id ? -1 : 1));

  const choose = (cands: PlayerDefinition[]): PlayerDefinition => {
    const fav = cands.filter((p) => favored.has(p.teamId));
    return fav.length && rng.chance(0.6) ? rng.pick(fav) : rng.pick(cands);
  };
  const slots: Slot[] = ["P", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"];
  slots.forEach((slot, i) => {
    let cands = cost1.filter((p) => !used.has(p.id) && (slot === "DH" ? p.mainPosition !== "P" : p.mainPosition === slot));
    if (!cands.length) cands = cost1.filter((p) => !used.has(p.id) && p.subPositions.includes(slot as FieldPos));
    const pick = choose(cands);
    used.add(pick.id);
    pool[pick.id]--;
    const inst: PlayerInstance = { instanceId: `u${i + 1}`, playerId: pick.id, stars: 1 };
    units.push(inst);
    field[slot] = inst.instanceId;
  });

  const state: GameState = {
    version: STATE_VERSION,
    dataVersion: DATA_VERSION,
    seed,
    rng: {},
    phase: "PREPARATION",
    matchIndex: 0,
    hp: ECONOMY.startHp,
    gold: ECONOMY.startGold,
    level: ECONOMY.startLevel,
    xp: 0,
    streak: 0,
    record: { w: 0, l: 0, d: 0 },
    totalHomeRuns: 0,
    nextInstance: units.length + 1,
    units,
    bench: new Array(ECONOMY.benchSize).fill(null),
    field,
    order: recommendOrder(units, field),
    shop: { slots: new Array(ECONOMY.shopSize).fill(null), locked: false },
    pool,
    opponent: generateOpponent(seed, 0),
    match: null,
    playback: 0,
    lastSummary: null,
    history: [],
  };
  fillShop(state, stream(state.rng, seed, "shop"));
  return state;
}

/** Shallow sanity check for loaded saves. */
export function isValidState(x: unknown): x is GameState {
  if (!x || typeof x !== "object") return false;
  const s = x as Partial<GameState>;
  return s.version === STATE_VERSION && typeof s.seed === "number" && Array.isArray(s.units) && Array.isArray(s.bench)
    && !!s.field && !!s.shop && !!s.pool && !!s.opponent && typeof s.phase === "string";
}
