/**
 * The only way game state changes. apply() is pure: it clones, mutates the clone, returns it.
 * Invalid commands return the original state plus an error message.
 */
import { ECONOMY, getPlayer } from "./data";
import { addXp, damage, income, nextStreak, sellValue, copiesOf, stageOf, roundOf, totalMatches } from "./economy";
import { fitLevel, syncOrder, validateLineup } from "./lineup";
import { recommendBest } from "./advisor";
import { simulateMatch } from "./match";
import { benchIndexOf, fieldSlotOf, removeInstance, resolveMerges } from "./merging";
import { generateOpponent } from "./opponent";
import { deriveSeed, stream } from "./rng";
import { fillShop } from "./shop";
import type { ApplyResult, Command, GameEvent, GameState, PlayerInstance, RoundSummary, Slot } from "./types";
import { LINEUP_SLOTS } from "./types";

const fail = (state: GameState, error: string): ApplyResult => ({ state, events: [], error });

function clone(state: GameState): GameState {
  return structuredClone(state);
}

function unit(state: GameState, id: string): PlayerInstance | undefined {
  return state.units.find((u) => u.instanceId === id);
}

/** Is another copy of this player already on the field (excluding given instance ids)? */
function duplicateOnField(state: GameState, playerId: string, exclude: string[]): boolean {
  return LINEUP_SLOTS.some((s) => {
    const id = state.field[s];
    if (!id || exclude.includes(id)) return false;
    return unit(state, id)?.playerId === playerId;
  });
}

function canStand(state: GameState, instanceId: string, slot: Slot): boolean {
  const u = unit(state, instanceId);
  return !!u && fitLevel(getPlayer(u.playerId), slot) !== "invalid";
}

function replaceInOrder(order: string[], outId: string | null, inId: string | null): string[] {
  if (!outId || !inId) return order;
  return order.map((id) => (id === outId ? inId : id));
}

export function lineupOf(state: GameState) {
  return { units: state.units, field: state.field, order: state.order };
}

export function apply(state: GameState, cmd: Command): ApplyResult {
  const prep = state.phase === "PREPARATION";
  switch (cmd.t) {
    case "Buy": {
      if (!prep) return fail(state, "준비 단계에서만 영입할 수 있습니다");
      const pid = state.shop.slots[cmd.shopSlot];
      if (!pid) return fail(state, "빈 슬롯입니다");
      const def = getPlayer(pid);
      if (state.gold < def.cost) return fail(state, "골드가 부족합니다");
      const benchFree = state.bench.includes(null);
      const sameOne = state.units.filter((u) => u.playerId === pid && u.stars === 1).length;
      if (!benchFree && sameOne < 2) return fail(state, "벤치가 가득 찼습니다");
      const s = clone(state);
      s.gold -= def.cost;
      s.shop.slots[cmd.shopSlot] = null;
      const inst: PlayerInstance = { instanceId: `u${s.nextInstance++}`, playerId: pid, stars: 1 };
      s.units.push(inst);
      const free = s.bench.indexOf(null);
      if (free >= 0 && !(sameOne >= 2)) s.bench[free] = inst.instanceId;
      const events: GameEvent[] = [{ t: "Bought", playerId: pid }, ...resolveMerges(s, pid)];
      // if no merge happened (cannot, given checks) ensure placement
      if (unit(s, inst.instanceId) && !fieldSlotOf(s, inst.instanceId) && benchIndexOf(s, inst.instanceId) < 0) {
        const f = s.bench.indexOf(null);
        if (f >= 0) s.bench[f] = inst.instanceId;
      }
      s.order = syncOrder(s.field, s.order);
      return { state: s, events };
    }
    case "Sell": {
      if (!prep) return fail(state, "준비 단계에서만 판매할 수 있습니다");
      const u = unit(state, cmd.instanceId);
      if (!u) return fail(state, "선수를 찾을 수 없습니다");
      const s = clone(state);
      const def = getPlayer(u.playerId);
      const gold = sellValue(def.cost, u.stars);
      s.gold += gold;
      s.pool[u.playerId] = (s.pool[u.playerId] ?? 0) + copiesOf(u.stars);
      removeInstance(s, u.instanceId);
      s.order = syncOrder(s.field, s.order);
      return { state: s, events: [{ t: "Sold", playerId: u.playerId, gold }] };
    }
    case "Reroll": {
      if (!prep) return fail(state, "준비 단계에서만 리롤할 수 있습니다");
      if (state.gold < ECONOMY.rerollCost) return fail(state, "골드가 부족합니다");
      const s = clone(state);
      s.gold -= ECONOMY.rerollCost;
      s.shop.locked = false;
      fillShop(s, stream(s.rng, s.seed, "shop"));
      return { state: s, events: [{ t: "Rerolled" }] };
    }
    case "BuyXp": {
      if (!prep) return fail(state, "준비 단계에서만 가능합니다");
      if (state.level >= ECONOMY.maxLevel) return fail(state, "최대 레벨입니다");
      if (state.gold < ECONOMY.xpCost) return fail(state, "골드가 부족합니다");
      const s = clone(state);
      s.gold -= ECONOMY.xpCost;
      const r = addXp(s.level, s.xp, ECONOMY.xpPerBuy);
      s.level = r.level;
      s.xp = r.xp;
      return { state: s, events: r.gained ? [{ t: "LevelUp", level: s.level }] : [] };
    }
    case "ToggleLock": {
      if (!prep) return fail(state, "준비 단계에서만 가능합니다");
      const s = clone(state);
      s.shop.locked = !s.shop.locked;
      return { state: s, events: [] };
    }
    case "Move": {
      if (!prep) return fail(state, "준비 단계에서만 배치할 수 있습니다");
      const u = unit(state, cmd.instanceId);
      if (!u) return fail(state, "선수를 찾을 수 없습니다");
      const s = clone(state);
      const fromSlot = fieldSlotOf(s, u.instanceId);
      const fromBench = benchIndexOf(s, u.instanceId);
      if (cmd.to.zone === "field") {
        const slot = cmd.to.slot;
        if (fromSlot === slot) return { state, events: [] };
        if (!canStand(s, u.instanceId, slot)) return fail(state, slot === "P" ? "투수 자리에는 투수만 설 수 있습니다" : "투수는 야수 자리에 설 수 없습니다");
        const occupant = s.field[slot];
        if (duplicateOnField(s, u.playerId, [u.instanceId, ...(occupant ? [occupant] : [])])) return fail(state, "같은 선수는 동시에 두 자리에 설 수 없습니다");
        if (fromSlot) {
          // field <-> field swap (or move into empty)
          if (occupant && !canStand(s, occupant, fromSlot)) {
            const free = s.bench.indexOf(null);
            if (free < 0) return fail(state, "교체된 선수를 보낼 벤치 자리가 없습니다");
            s.bench[free] = occupant;
            s.field[fromSlot] = null;
            s.order = s.order.filter((id) => id !== occupant);
          } else {
            s.field[fromSlot] = occupant;
          }
          s.field[slot] = u.instanceId;
        } else {
          // bench -> field; occupant (if any) goes to the bench slot we came from
          s.bench[fromBench] = occupant;
          s.field[slot] = u.instanceId;
          s.order = replaceInOrder(s.order, occupant, u.instanceId);
        }
      } else {
        const idx = cmd.to.index;
        if (idx < 0 || idx >= s.bench.length) return fail(state, "잘못된 벤치 위치");
        const occupant = s.bench[idx];
        if (fromBench >= 0) {
          s.bench[fromBench] = occupant;
          s.bench[idx] = u.instanceId;
        } else if (fromSlot) {
          if (occupant) {
            if (!canStand(s, occupant, fromSlot)) return fail(state, "그 선수는 이 포지션에 설 수 없습니다");
            if (duplicateOnField(s, unit(s, occupant)!.playerId, [u.instanceId])) return fail(state, "같은 선수는 동시에 두 자리에 설 수 없습니다");
          }
          s.field[fromSlot] = occupant;
          s.bench[idx] = u.instanceId;
          s.order = occupant ? replaceInOrder(s.order, u.instanceId, occupant) : s.order.filter((id) => id !== u.instanceId);
        }
      }
      s.order = syncOrder(s.field, s.order);
      return { state: s, events: [] };
    }
    case "MoveOrder": {
      if (!prep) return fail(state, "준비 단계에서만 가능합니다");
      const j = cmd.index + cmd.dir;
      if (cmd.index < 0 || cmd.index >= state.order.length || j < 0 || j >= state.order.length) return fail(state, "이동할 수 없습니다");
      const s = clone(state);
      [s.order[cmd.index], s.order[j]] = [s.order[j], s.order[cmd.index]];
      return { state: s, events: [] };
    }
    case "SwapOrder": {
      if (!prep) return fail(state, "준비 단계에서만 가능합니다");
      const n = state.order.length;
      if (cmd.a < 0 || cmd.b < 0 || cmd.a >= n || cmd.b >= n) return fail(state, "잘못된 타순");
      const s = clone(state);
      [s.order[cmd.a], s.order[cmd.b]] = [s.order[cmd.b], s.order[cmd.a]];
      return { state: s, events: [] };
    }
    case "AutoLineup": {
      if (!prep) return fail(state, "준비 단계에서만 가능합니다");
      const s = clone(state);
      const prevBench = s.bench.filter((x): x is string => !!x);
      const prevField = LINEUP_SLOTS.map((sl) => s.field[sl]).filter((x): x is string => !!x);
      const { field, order } = recommendBest(s.units, { field: s.field, order: s.order });
      const onField = new Set(Object.values(field).filter(Boolean));
      const benchList = [...prevBench, ...prevField].filter((id) => !onField.has(id));
      s.field = field;
      s.order = order;
      s.bench = new Array(ECONOMY.benchSize).fill(null);
      benchList.slice(0, ECONOMY.benchSize).forEach((id, i) => (s.bench[i] = id));
      return { state: s, events: [] };
    }
    case "StartMatch": {
      if (!prep) return fail(state, "지금은 경기를 시작할 수 없습니다");
      const issues = validateLineup(state.units, state.field, state.order);
      if (issues.length) return fail(state, issues[0].message);
      const s = clone(state);
      const seed = deriveSeed(s.seed, "match", s.matchIndex);
      const result = simulateMatch(
        { name: "MY TEAM", units: s.units, field: s.field, order: s.order },
        { name: s.opponent.name, units: s.opponent.units, field: s.opponent.field, order: s.opponent.order, handicap: s.opponent.handicap },
        seed,
      );
      s.match = { seed, goldAtStart: s.gold, result };
      s.playback = 0;
      s.phase = "BATTLE";
      return { state: s, events: [{ t: "MatchStarted" }] };
    }
    case "FinishMatch": {
      // Reward is granted exactly once: only valid from BATTLE.
      if (state.phase !== "BATTLE" || !state.match) return fail(state, "진행 중인 경기가 없습니다");
      const s = clone(state);
      const r = s.match!.result;
      const outcome: "W" | "L" | "D" = r.winner === "home" ? "W" : r.winner === "away" ? "L" : "D";
      const streakAfter = nextStreak(s.streak, outcome);
      const inc = income(s.matchIndex + 1, s.match!.goldAtStart, outcome, streakAfter);
      const stage = stageOf(s.matchIndex);
      const dmg = outcome === "L" ? damage(stage, r.awayScore - r.homeScore) : 0;
      s.gold += inc.total;
      s.hp = Math.max(0, s.hp - dmg);
      s.streak = streakAfter;
      if (outcome === "W") s.record.w++; else if (outcome === "L") s.record.l++; else s.record.d++;
      const hr = r.batting.filter((b) => b.side === "home").reduce((a, b) => a + b.hr, 0);
      s.totalHomeRuns += hr;
      const xp = addXp(s.level, s.xp, ECONOMY.xpPerRound);
      const gainedXp = s.level >= ECONOMY.maxLevel ? 0 : ECONOMY.xpPerRound;
      s.level = xp.level;
      s.xp = xp.xp;
      const summary: RoundSummary = {
        matchIndex: s.matchIndex, stage, round: roundOf(s.matchIndex), outcome,
        homeScore: r.homeScore, awayScore: r.awayScore, opponentName: s.opponent.name,
        income: inc, damage: dmg, hpAfter: s.hp, xpGained: gainedXp, streakAfter, homeRuns: hr,
      };
      s.lastSummary = summary;
      s.history.push(summary);
      s.playback = r.events.length;
      s.phase = "ROUND_RESULT";
      const events: GameEvent[] = [{ t: "MatchFinished", summary }];
      if (xp.gained) events.push({ t: "LevelUp", level: s.level });
      return { state: s, events };
    }
    case "NextRound": {
      if (state.phase !== "ROUND_RESULT") return fail(state, "결과 화면에서만 진행할 수 있습니다");
      const s = clone(state);
      const last = s.matchIndex >= totalMatches() - 1;
      if (s.hp <= 0) {
        s.phase = "GAME_OVER";
        return { state: s, events: [{ t: "GameEnded", victory: false }] };
      }
      if (last) {
        const victory = s.lastSummary?.outcome === "W";
        s.phase = victory ? "VICTORY" : "GAME_OVER";
        return { state: s, events: [{ t: "GameEnded", victory }] };
      }
      s.matchIndex++;
      s.match = null;
      s.playback = 0;
      if (!s.shop.locked) fillShop(s, stream(s.rng, s.seed, "shop"));
      s.opponent = generateOpponent(s.seed, s.matchIndex);
      s.phase = "PREPARATION";
      return { state: s, events: [{ t: "RoundAdvanced", matchIndex: s.matchIndex }] };
    }
    case "SetPlayback": {
      // renderer bookkeeping only; never touches the result
      if (state.phase !== "BATTLE" || !state.match) return fail(state, "진행 중인 경기가 없습니다");
      const s = clone(state);
      s.playback = Math.max(0, Math.min(cmd.index, s.match!.result.events.length));
      return { state: s, events: [] };
    }
    case "DevSetGold": {
      const s = clone(state);
      s.gold = Math.max(0, Math.floor(cmd.value));
      return { state: s, events: [] };
    }
    case "DevSpawn": {
      const free = state.bench.indexOf(null);
      if (free < 0) return fail(state, "벤치가 가득 찼습니다");
      const s = clone(state);
      const inst: PlayerInstance = { instanceId: `u${s.nextInstance++}`, playerId: cmd.playerId, stars: cmd.stars ?? 1 };
      s.pool[cmd.playerId] = Math.max(0, (s.pool[cmd.playerId] ?? 0) - copiesOf(inst.stars));
      s.units.push(inst);
      s.bench[free] = inst.instanceId;
      return { state: s, events: [{ t: "Bought", playerId: cmd.playerId }, ...resolveMerges(s, cmd.playerId)] };
    }
  }
}
